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
import { ALL_SECTIONS } from "@statsify/skyblock/networth";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { Logger } from "@statsify/logger";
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
  toBingoView,
  toMemberStats,
} from "@statsify/skyblock";
import { type ReturnModelType, getModelForClass, type types } from "@typegoose/typegoose";
import { gunzipJson, gzipJson } from "./zip.ts";
import type {
  BingoView,
  MemberView,
  PlayerRef,
  SectionInput,
  SkyBlockProfileView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { APIData } from "@statsify/util";
import type { PlayerService } from "#player";
import type { SkyBlockLeaderboardService } from "./leaderboards/skyblock-leaderboard.service.ts";

const STORED_MAX_AGE = 300_000;
const LIVE_MAX_AGE = 60_000;
const SECTION_CACHE_SECONDS = 300;
const BINGO_CACHE_SECONDS = 300;
// Bump it when a section's shape changes.
const SECTION_VERSION = 8;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const STORED_COPIES = ["museum", "garden"] as const;

type StoredCopy = (typeof STORED_COPIES)[number];

// Mongo leaves out the default rank.
const isRanked = (rank: string | undefined) => rank !== undefined && rank !== "DEFAULT";

interface SkyBlockPlayer extends PlayerRef {
  ranked: boolean;
  skyblock: PlayerSkyBlock;
}

const isFresh = (fetchedAt: number, cache: CacheLevel) =>
  cache === CacheLevel.CACHE_ONLY ||
  Date.now() - fetchedAt < (cache === CacheLevel.LIVE ? LIVE_MAX_AGE : STORED_MAX_AGE);

function toUnavailable(error: HypixelUnavailableError) {
  if (error instanceof HypixelThrottledError) {
    return new SkyBlockUnavailableException("throttled", error.retryAfter);
  }

  return new SkyBlockUnavailableException("hypixel");
}

const toIsoTime = (fetchedAt: number) => new Date(fetchedAt).toISOString();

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

export class SkyBlockService {
  readonly #logger = new Logger("SkyBlockService");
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
    const reads = {
      items: needs.has("items") ? this.#pricesService.getItems() : undefined,
    };
    const [
      {
        player: { ranked, skyblock, ...player },
        profiles,
        fetchedAt,
        newlyStored,
      },
      prices,
      items,
    ] = await Promise.all([
      this.#getPlayerProfiles(tag, cache),
      needs.has("prices") ? this.#pricesService.getPriceMap(reads) : undefined,
      reads.items,
    ]);

    const summaries = getProfileSummaries(profiles, player.uuid);
    const summary = selectProfile(summaries, profileName);
    if (!summary) {
      throw new SkyBlockNotFoundException(profileName === undefined ? "skyblock" : "profile");
    }
    const profile = profiles.find(({ profile_id }) => profile_id === summary.id)!;
    const member = profile.members[player.uuid];

    if ((needs.has("prices") && !prices) || (needs.has("items") && !items)) {
      throw new SkyBlockUnavailableException("market");
    }

    const [museum, garden] = await Promise.all([
      needs.has("museum") && hasMuseum(profile)
        ? this.#getStoredCopy("museum", profile.profile_id, cache, {
            required: sections.includes("museum"),
          })
        : undefined,
      needs.has("garden")
        ? this.#getStoredCopy("garden", profile.profile_id, cache, { required: true })
        : undefined,
    ]);

    if (newlyStored || museum?.newlyStored) {
      const onlyProfile = newlyStored ? undefined : profile.profile_id;
      void this.#rankMembers(player.uuid, profiles, onlyProfile).catch((error) =>
        this.#logger.error(error)
      );
    }

    const input: SectionInput = {
      uuid: player.uuid,
      profile,
      member,
      museum: museum?.value?.[player.uuid],
      garden: garden?.value,
      prices,
      items: items?.parsed,
      rawItems: items?.raw,
      ranked,
    };

    const computed = await Promise.all(
      sections.map(async (name) => {
        const section = await this.#getSection(name, input, fetchedAt, {
          museum: museum?.fetchedAt,
          garden: garden?.fetchedAt,
        });

        return [name, section] as const;
      })
    );

    return {
      ...player,
      ...summary,
      ...getProfileDetails(profile, player.uuid),
      profiles: summaries,
      player: skyblock,
      member: Object.fromEntries(computed),
    };
  }

  async getBingo(tag: string): Promise<PlayerRef & BingoView> {
    const [resource, { uuid, displayName, bingo }] = await Promise.all([
      this.#resourcesService.getBingo(),
      this.#getPlayer(tag, CacheLevel.CACHE_ONLY).then(async (player) => ({
        ...player,
        bingo: await this.#getPlayerBingo(player.uuid),
      })),
    ]);

    if (!resource) throw new SkyBlockUnavailableException("hypixel");
    return { uuid, displayName, ...toBingoView(resource, bingo) };
  }

  async #getPlayerProfiles(tag: string, cache: CacheLevel) {
    const player = await this.#getPlayer(tag, cache);
    const { uuid } = player;
    const fetch = () => this.#hypixelService.getSkyBlockProfiles(uuid);
    const stored = await this.#getStored(
      this.#profilesModel,
      { uuid },
      `profiles:${uuid}`,
      cache,
      fetch
    ).catch((error: unknown) => {
      if (error instanceof HypixelUnavailableError) throw toUnavailable(error);
      throw error;
    });
    if (!stored?.value) throw new SkyBlockNotFoundException("skyblock");

    const { value: profiles, fetchedAt, newlyStored } = stored;
    return { player, profiles, fetchedAt, newlyStored };
  }

  async #getPlayerBingo(uuid: string) {
    const key = `skyblock:bingo:${uuid}`;
    const cached = await this.#buffers.get(key);
    if (cached) return gunzipJson<APIData | null>(cached);

    const bingo = await this.#hypixelService.getSkyBlockBingo(uuid).catch((error) => {
      throw error instanceof HypixelUnavailableError ? toUnavailable(error) : error;
    });
    await this.#redis.set(key, await gzipJson(bingo), {
      expiration: { type: "EX", value: BINGO_CACHE_SECONDS },
    });
    return bingo;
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

  async #rankMembers(uuid: string, profiles: APIData[], profileId?: string) {
    const ranked = profileId
      ? profiles.filter((profile) => profile.profile_id === profileId)
      : profiles;

    const items = this.#pricesService.getItems();
    const [players, prices, loaded, museums] = await Promise.all([
      this.#playerService.getKnownPlayers(
        ranked.flatMap((profile) => Object.keys(profile.members))
      ),
      this.#pricesService.getPriceMap({ items }),
      items,
      Promise.all(
        ranked.map((profile) =>
          this.#getStoredCopy("museum", profile.profile_id, CacheLevel.CACHE_ONLY)
        )
      ),
    ]);
    if (!prices || !loaded) return;

    const leftMemberIds = ranked.flatMap((profile) =>
      Object.keys(profile.members)
        .filter((member) => !isMember(profile, member))
        .map((member) => skyblockStatsId(member, profile.profile_id))
    );

    const rows = await Promise.all(
      ranked.flatMap((profile, index) =>
        Object.entries<APIData>(profile.members)
          .filter(([member]) => isMember(profile, member) && players.has(member))
          .map(async ([member, raw]): Promise<SkyBlockStatsRow> => {
            const input: SectionInput = {
              uuid: member,
              profile,
              member: raw,
              museum: museums[index]?.value?.[member],
              prices,
              items: loaded.parsed,
              rawItems: loaded.raw,
              ranked: isRanked(players.get(member)?.rank),
            };

            const computed = await Promise.all(
              MEMBER_STATS_SECTIONS.map(
                async (name) => [name, await ALL_SECTIONS[name].compute(input)] as const
              )
            );
            const view: MemberView = Object.fromEntries(computed);

            return {
              uuid: member,
              profileId: profile.profile_id,
              cuteName: profile.cute_name,
              gameMode: getGameMode(profile),
              boards: toMemberStats(input, view),
            };
          })
      )
    );

    await this.#leaderboardService.addMembers(
      uuid,
      profiles.map((profile) => profile.profile_id),
      rows,
      leftMemberIds
    );
  }

  #getStoredCopy(
    copy: StoredCopy,
    profileId: string,
    cache: CacheLevel,
    { required = false } = {}
  ) {
    const { model, fetch } = this.#copies[copy];

    return this.#getStored(model, { profileId }, `${copy}:${profileId}`, cache, () =>
      fetch(profileId)
    ).catch((error: unknown) => {
      if (!(error instanceof HypixelUnavailableError)) throw error;
      if (required) throw toUnavailable(error);
      return undefined;
    });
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
      if (!stored) throw failure;

      this.#logger.warn(
        `Serving ${key} from ${toIsoTime(stored.fetchedAt)}: a refetch failed under a minute ago`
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
      if (!stored) throw error;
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

    const fallback =
      storedAt === undefined ? "no stored copy" : `serving the copy from ${toIsoTime(storedAt)}`;
    this.#logger.warn(`Couldn't refetch ${key}: ${error.message}; ${fallback}`);
  }

  async #compress(response: unknown, key: string) {
    const data = await gzipJson(response);
    if (data.length > MAX_DOCUMENT_BYTES) {
      this.#logger.warn(`Not storing SkyBlock ${key}: ${data.length} bytes gzipped`);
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
