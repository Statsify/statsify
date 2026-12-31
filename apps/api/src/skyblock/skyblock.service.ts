/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  PlayerNotFoundException,
  SkyBlockNotFoundException,
  SkyBlockUnavailableException,
} from "@statsify/api-client";
import { FAILURE_BACKOFF } from "./skyblock-copies.service.ts";
import type { SkyBlockPricesService } from "./skyblock-prices.service.ts";
import type { SkyBlockResourcesService } from "./skyblock-resources.service.ts";
import { type HypixelService, HypixelThrottledError, HypixelUnavailableError } from "#hypixel";
import { ALL_SECTIONS, getNetworthTotals } from "@statsify/skyblock/networth";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import {
  type PlayerSkyBlock,
  SkyBlockGarden,
  SkyBlockMuseum,
  SkyBlockProfiles,
  type SkyBlockStatsRow,
  skyblockStatsId,
} from "@statsify/schemas";
import {
  MEMBER_STATS_SECTIONS,
  getGameMode,
  getProfileDetails,
  getProfileSummaries,
  hasMuseum,
  isMember,
  selectProfile,
  toAuctionListings,
  toBingoView,
  toMemberStats,
} from "@statsify/skyblock";
import { type ReturnModelType, getModelForClass, type types } from "@typegoose/typegoose";
import { gunzipJson, gzipJson } from "./zip.ts";
import { rootLogger } from "../logger.ts";
import type {
  AuctionListing,
  BingoView,
  MemberStatsView,
  MemberView,
  PlayerRef,
  ProfileSummary,
  SectionInput,
  SectionNeed,
  SkyBlockProfileView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { APIData } from "@statsify/util";
import type { PlayerService } from "#player";
import type { SkyBlockLeaderboardService } from "./leaderboards/skyblock-leaderboard.service.ts";

const STORED_MAX_AGE = 300_000;
const LIVE_MAX_AGE = 60_000;
const SECTION_CACHE_SECONDS = 300;
const RESPONSE_CACHE_SECONDS = 300;
// Bump it when a section's shape changes.
const SECTION_VERSION = 8;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const STORED_COPIES = ["museum", "garden"] as const;

type StoredCopy = (typeof STORED_COPIES)[number];

const logger = rootLogger.child({ context: "SkyBlockService" });

const isRanked = (rank = "DEFAULT") => rank !== "DEFAULT";

interface SkyBlockPlayer extends PlayerRef {
  ranked: boolean;
  skyblock: PlayerSkyBlock;
}

function isFresh(fetchedAt: number, cache: CacheLevel) {
  if (cache === CacheLevel.CACHE_ONLY) return true;

  const maxAge = cache === CacheLevel.LIVE ? LIVE_MAX_AGE : STORED_MAX_AGE;

  return Date.now() - fetchedAt < maxAge;
}

function toUnavailable(error: HypixelUnavailableError) {
  if (error instanceof HypixelThrottledError) {
    return new SkyBlockUnavailableException("throttled", error.retryAfter);
  }

  return new SkyBlockUnavailableException("hypixel");
}

function rethrowUnavailable(error: unknown): never {
  throw error instanceof HypixelUnavailableError ? toUnavailable(error) : error;
}

const MARKET_NEEDS = ["prices", "items", "rawItems"] as const satisfies SectionNeed[];

type Market = Pick<SectionInput, (typeof MARKET_NEEDS)[number]>;

// A need no requested section lists stays unloaded. defineSection keeps sections from reading it.
const isLoaded = (market: Partial<Market>, needs: Set<SectionNeed>): market is Market =>
  MARKET_NEEDS.every((need) => !needs.has(need) || market[need] !== undefined);

const getFailureKey = (key: string) => `skyblock:failed:${key}`;

interface StoredFailure {
  throttled: boolean;
  retryAt?: number;
}

interface StoredResponse {
  fetchedAt: number;
  data: Buffer;
}

const readStored = async <T>({ data, fetchedAt }: StoredResponse) => ({
  value: await gunzipJson<T>(data),
  fetchedAt,
  newlyStored: false,
});

async function getStatsRow(input: SectionInput): Promise<SkyBlockStatsRow> {
  const networth = await getNetworthTotals(input);
  const sections = await Promise.all(
    MEMBER_STATS_SECTIONS.map(
      async (name) => [name, await ALL_SECTIONS[name].compute(input)] as const
    )
  );
  const view = Object.fromEntries(sections) as MemberStatsView;

  return {
    uuid: input.uuid,
    profileId: input.profile.profile_id,
    cuteName: input.profile.cute_name,
    gameMode: getGameMode(input.profile),
    boards: toMemberStats(input, view, networth),
  };
}

export class SkyBlockService {
  readonly #profilesModel = getModelForClass(SkyBlockProfiles);
  readonly #copies = {
    museum: {
      model: getModelForClass(SkyBlockMuseum),
      fetch: async (profileId: string): Promise<APIData> =>
        (await this.#hypixelService.getSkyBlockMuseum(profileId)).members,
    },
    garden: {
      model: getModelForClass(SkyBlockGarden),
      fetch: (profileId: string) => this.#hypixelService.getSkyBlockGarden(profileId),
    },
  };

  readonly #playerService: PlayerService;
  readonly #hypixelService: HypixelService;
  readonly #pricesService: SkyBlockPricesService;
  readonly #resourcesService: SkyBlockResourcesService;
  readonly #leaderboardService: SkyBlockLeaderboardService;
  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(
    playerService: PlayerService,
    hypixelService: HypixelService,
    pricesService: SkyBlockPricesService,
    resourcesService: SkyBlockResourcesService,
    leaderboardService: SkyBlockLeaderboardService,
    redis: RedisClient
  ) {
    this.#playerService = playerService;
    this.#hypixelService = hypixelService;
    this.#pricesService = pricesService;
    this.#resourcesService = resourcesService;
    this.#leaderboardService = leaderboardService;
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  async getProfile(
    tag: string,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profileName?: string
  ): Promise<SkyBlockProfileView> {
    const needs = new Set(sections.flatMap((name) => ALL_SECTIONS[name].needs));
    const [{ player, profiles, fetchedAt, newlyStored }, market] = await Promise.all([
      this.#getPlayerProfiles(tag, cache),
      this.#getMarket(needs),
    ]);

    const { uuid, displayName, ranked, skyblock } = player;
    const summaries = getProfileSummaries(profiles, uuid);

    try {
      const summary = selectProfile(summaries, profileName);

      if (!summary) {
        throw new SkyBlockNotFoundException(profileName === undefined ? "skyblock" : "profile");
      }

      if (!isLoaded(market, needs)) {
        throw new SkyBlockUnavailableException("market");
      }

      const profile = profiles.find(({ profile_id }) => profile_id === summary.id)!;
      const { museum, garden } = await this.#getStoredCopies(summary, sections, cache);

      if (!newlyStored && museum?.newlyStored) {
        void this.#rankFromNewestCopy(profile).catch((error) => logger.error(error));
      }

      const input: SectionInput = {
        uuid,
        profile,
        member: profile.members[uuid],
        museum: museum?.value?.[uuid],
        garden: garden?.value,
        ranked,
        ...market,
      };

      const copyTimes = { museum: museum?.fetchedAt, garden: garden?.fetchedAt };
      const computed = await Promise.all(
        sections.map(
          async (name) => [name, await this.#getSection(name, input, fetchedAt, copyTimes)] as const
        )
      );

      return {
        uuid,
        displayName,
        ...summary,
        ...getProfileDetails(profile, uuid),
        profiles: summaries,
        player: skyblock,
        member: Object.fromEntries(computed),
      };
    } finally {
      // Ranking reads the museum that #getStoredCopies may have just stored.
      if (newlyStored) {
        void this.#rankMembers(uuid, profiles).catch((error) => logger.error(error));
      }
    }
  }

  async getBingo(tag: string): Promise<PlayerRef & BingoView> {
    const { uuid, displayName } = await this.#getPlayer(tag, CacheLevel.CACHE_ONLY);
    const [resource, bingo] = await Promise.all([
      this.#resourcesService.getBingo(),
      this.#getCachedResponse(`skyblock:bingo:${uuid}`, () =>
        this.#hypixelService.getSkyBlockBingo(uuid)
      ),
    ]);

    if (!resource) throw new SkyBlockUnavailableException("hypixel");

    return { uuid, displayName, ...toBingoView(resource, bingo) };
  }

  async getAuctions(tag: string): Promise<PlayerRef & { listings: AuctionListing[] }> {
    const { uuid, displayName } = await this.#getPlayer(tag, CacheLevel.CACHE_ONLY);
    const auctions = await this.#getCachedResponse(`skyblock:auctions:${uuid}`, () =>
      this.#hypixelService.getSkyBlockAuctions(uuid)
    );

    return { uuid, displayName, listings: toAuctionListings(auctions, Date.now()) };
  }

  async #getMarket(needs: Set<SectionNeed>): Promise<Partial<Market>> {
    const items = needs.has("items") ? await this.#pricesService.getItems() : undefined;
    const prices =
      items && needs.has("prices") ? await this.#pricesService.getPriceMap(items) : undefined;

    return { items: items?.parsed, rawItems: items?.raw, prices };
  }

  async #getPlayerProfiles(tag: string, cache: CacheLevel) {
    const playerCache = cache === CacheLevel.LIVE ? CacheLevel.CACHE : cache;
    const player = await this.#getPlayer(tag, playerCache);
    const { uuid } = player;
    const fetch = () => this.#hypixelService.getSkyBlockProfiles(uuid);
    const stored = await this.#getStored(
      this.#profilesModel,
      { uuid },
      `profiles:${uuid}`,
      cache,
      fetch
    );

    if (!stored?.value) {
      if (stored?.newlyStored) await this.#leaderboardService.removePlayer(uuid);
      throw new SkyBlockNotFoundException("skyblock");
    }

    const { value: profiles, fetchedAt, newlyStored } = stored;

    return { player, profiles, fetchedAt, newlyStored };
  }

  async #getCachedResponse<T>(key: string, fetch: () => Promise<T>): Promise<T> {
    const cached = await this.#buffers.get(key);

    if (cached) return gunzipJson<T>(cached);

    const response = await fetch().catch(rethrowUnavailable);
    await this.#redis.set(key, await gzipJson(response), {
      expiration: { type: "EX", value: RESPONSE_CACHE_SECONDS },
    });

    return response;
  }

  async #getPlayer(tag: string, cache: CacheLevel): Promise<SkyBlockPlayer> {
    const player = await this.#playerService.get(tag, cache, {
      displayName: true,
      rank: true,
      skyblock: true,
    });

    if (!player) throw new PlayerNotFoundException();

    const { uuid, displayName, rank, skyblock } = player;

    return { uuid, displayName, ranked: isRanked(rank), skyblock };
  }

  async #rankFromNewestCopy({ profile_id: profileId, members }: APIData) {
    const newestFirst = await this.#profilesModel
      .find({ uuid: { $in: Object.keys(members) } })
      .sort({ fetchedAt: -1 })
      .exec();

    // A member whose newer copy doesn't list the profile has left it.
    const leftUuids: string[] = [];

    for (const copy of newestFirst) {
      // oxlint-disable-next-line no-await-in-loop -- reads older copies only if needed
      const { value: profiles } = await readStored<APIData[] | null>(copy);

      if (profiles?.some((profile) => profile.profile_id === profileId)) {
        return this.#rankMembers(copy.uuid, profiles, profileId, leftUuids);
      }

      leftUuids.push(copy.uuid);
    }
  }

  async #rankMembers(
    uuid: string,
    profiles: APIData[],
    profileId?: string,
    leftUuids: string[] = []
  ) {
    const profilesToRank = profileId
      ? profiles.filter((profile) => profile.profile_id === profileId)
      : profiles;

    const items = await this.#pricesService.getItems();
    const prices = items && (await this.#pricesService.getPriceMap(items));

    if (!prices) return;

    const [players, museums] = await Promise.all([
      this.#playerService.getKnownPlayers(
        profilesToRank.flatMap((profile) => Object.keys(profile.members))
      ),
      Promise.all(
        profilesToRank.map((profile) =>
          this.#getStoredCopy("museum", profile.profile_id, CacheLevel.CACHE_ONLY)
        )
      ),
    ]);

    const inputs: SectionInput[] = [];
    const leftMemberIds: string[] = [];

    for (const [index, profile] of profilesToRank.entries()) {
      for (const memberUuid of Object.keys(profile.members)) {
        if (!isMember(profile, memberUuid) || leftUuids.includes(memberUuid)) {
          leftMemberIds.push(skyblockStatsId(memberUuid, profile.profile_id));
          continue;
        }

        const player = players.get(memberUuid);

        if (!player) continue;

        inputs.push({
          uuid: memberUuid,
          profile,
          member: profile.members[memberUuid],
          museum: museums[index]?.value?.[memberUuid],
          prices,
          items: items.parsed,
          rawItems: items.raw,
          ranked: isRanked(player.rank),
        });
      }
    }

    const rows: SkyBlockStatsRow[] = [];

    for (const input of inputs) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- prices one member at a time
        rows.push(await getStatsRow(input));
      } catch (error) {
        logger.error(error);
      }
    }

    await this.#leaderboardService.addMembers(
      uuid,
      profiles.map((profile) => profile.profile_id),
      rows,
      leftMemberIds
    );
  }

  async #getStoredCopies(summary: ProfileSummary, sections: SkyBlockSection[], cache: CacheLevel) {
    const { id: profileId } = summary;
    const needs = sections.flatMap((name) => ALL_SECTIONS[name].needs);

    const [museum, garden] = await Promise.all([
      needs.includes("museum") && hasMuseum(summary)
        ? this.#getStoredCopy("museum", profileId, cache)
        : undefined,
      needs.includes("garden") ? this.#getStoredCopy("garden", profileId, cache) : undefined,
    ]);

    return { museum, garden };
  }

  #getStoredCopy(copy: StoredCopy, profileId: string, cache: CacheLevel) {
    const { model, fetch } = this.#copies[copy];

    return this.#getStored(model, { profileId }, `${copy}:${profileId}`, cache, () =>
      fetch(profileId)
    );
  }

  async #getStored<C extends types.AnyParamConstructor<StoredResponse>, T>(
    model: ReturnModelType<C>,
    filter: Partial<InstanceType<C>>,
    key: string,
    cache: CacheLevel,
    fetch: () => Promise<T>
  ) {
    const stored = await model.findOne(filter).exec();

    if (stored && isFresh(stored.fetchedAt, cache)) return readStored<T>(stored);
    if (cache === CacheLevel.CACHE_ONLY) return;

    const failure = await this.#getRecentFailure(key);

    if (failure) {
      if (!stored) throw toUnavailable(failure);

      logger.warn(
        { key, storedAt: stored.fetchedAt },
        "Serving a stored copy, since a refetch failed under a minute ago"
      );

      return readStored<T>(stored);
    }

    try {
      const value = await fetch();
      const fetchedAt = Date.now();

      const data = await this.#compress(value, key);

      if (data) {
        await model.replaceOne(filter, { ...filter, fetchedAt, data }, { upsert: true });
      }

      return { value, fetchedAt, newlyStored: data !== undefined };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      if (!stored) throw toUnavailable(error);

      return readStored<T>(stored);
    }
  }

  async #getRecentFailure(key: string) {
    const failure = await this.#redis.get(getFailureKey(key));

    if (failure === null) return;

    const { throttled, retryAt }: StoredFailure = JSON.parse(failure);

    if (!throttled) return new HypixelUnavailableError("a refetch failed under a minute ago");

    return new HypixelThrottledError(
      retryAt === undefined ? undefined : Math.max(0, retryAt - Date.now())
    );
  }

  async #recordFailure(key: string, error: HypixelUnavailableError, storedAt?: number) {
    const throttled = error instanceof HypixelThrottledError;
    const retryAfter = throttled ? error.retryAfter : undefined;
    const failure: StoredFailure = {
      throttled,
      retryAt: retryAfter === undefined ? undefined : Date.now() + retryAfter,
    };
    await this.#redis.set(getFailureKey(key), JSON.stringify(failure), {
      expiration: { type: "PX", value: FAILURE_BACKOFF },
    });

    logger.warn({ err: error, key, storedAt }, "Couldn't refetch from Hypixel");
  }

  async #compress(response: unknown, key: string) {
    const data = await gzipJson(response);

    if (data.length > MAX_DOCUMENT_BYTES) {
      logger.warn({ key, bytes: data.length }, "Not storing a SkyBlock response this large");
      return;
    }

    return data;
  }

  async #getSection(
    name: SkyBlockSection,
    input: SectionInput,
    fetchedAt: number,
    copies: Partial<Record<StoredCopy, number>>
  ) {
    const section = ALL_SECTIONS[name];
    const copyTimes = STORED_COPIES.filter((copy) => section.needs.includes(copy)).map(
      (copy) => copies[copy] ?? 0
    );
    const version = [fetchedAt, ...copyTimes].join(":");
    const key = `skyblock:section:v${SECTION_VERSION}:${input.uuid}:${input.profile.profile_id}:${name}:${version}`;

    const cached = await this.#buffers.get(key);

    if (cached) return gunzipJson<MemberView[SkyBlockSection]>(cached);

    const computed = await section.compute(input);
    await this.#redis.set(key, await gzipJson(computed), {
      expiration: { type: "EX", value: SECTION_CACHE_SECONDS },
    });

    return computed;
  }
}
