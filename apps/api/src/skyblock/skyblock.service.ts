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
import { FAILURE_BACKOFF, getFailureKey } from "./skyblock-copies.service.ts";
import type { SkyBlockPricesService } from "./skyblock-prices.service.ts";
import type { SkyBlockResourcesService } from "./skyblock-resources.service.ts";
import { type HypixelService, HypixelThrottledError, HypixelUnavailableError } from "#hypixel";
import { ALL_SECTIONS } from "@statsify/skyblock/networth";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { Logger } from "@statsify/logger";
import {
  type Player,
  SkyBlockGarden,
  SkyBlockMuseum,
  SkyBlockProfiles,
  type SkyBlockStatsRow,
  skyblockStatsId,
} from "@statsify/schemas";
import {
  MEMBER_STATS_SECTIONS,
  findProfile,
  getApiSettings,
  getGameMode,
  isMember,
  toBingoView,
  toMemberStats,
  toPlayerExtras,
  toProfileSummary,
  toProfilesView,
} from "@statsify/skyblock";
import { type ReturnModelType, getModelForClass } from "@typegoose/typegoose";
import { gunzipJson, gzipJson } from "./zip.ts";
import { hasMuseum } from "@statsify/skyblock/display";
import type {
  BingoView,
  MemberView,
  PlayerExtras,
  PlayerRef,
  PriceMap,
  SectionInput,
  SkyBlockProfileView,
  SkyBlockProfilesView,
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
const SECTION_VERSION = 7;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const STORED_COPIES = ["museum", "garden"] as const;

type StoredCopy = (typeof STORED_COPIES)[number];

// Mongo leaves out the default rank.
const isRanked = (rank: string | undefined) => rank !== undefined && rank !== "DEFAULT";

interface SkyBlockPlayer extends PlayerRef {
  ranked?: boolean;
  extras?: PlayerExtras;
}

function toSkyBlockPlayer({ uuid, displayName, rank, skyblock }: Player): SkyBlockPlayer {
  return {
    uuid,
    displayName,
    ranked: isRanked(rank),
    extras: skyblock && toPlayerExtras(skyblock),
  };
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

function sortSections(sections: SkyBlockSection[], prices: PriceMap | undefined, items: unknown) {
  const ready: SkyBlockSection[] = [];
  const marketDown: SkyBlockSection[] = [];
  for (const name of sections) {
    const sectionNeeds = ALL_SECTIONS[name].needs;
    const missesMarket =
      (!prices && sectionNeeds.includes("prices")) || (!items && sectionNeeds.includes("items"));

    if (missesMarket) marketDown.push(name);
    else ready.push(name);
  }

  return { ready, marketDown };
}

const toIsoTime = (fetchedAt: number) => new Date(fetchedAt).toISOString();

const readProfiles = async ({ data, fetchedAt }: SkyBlockProfiles, stale: boolean) => ({
  profiles: await gunzipJson<APIData[] | null>(data),
  fetchedAt,
  stale,
});

const readCopy = async ({ data, fetchedAt }: SkyBlockMuseum | SkyBlockGarden) => ({
  data: await gunzipJson<APIData | null>(data),
  fetchedAt,
  newlyStored: false,
});

export class SkyBlockService {
  readonly #logger = new Logger("SkyBlockService");
  readonly #profilesModel = getModelForClass(SkyBlockProfiles);
  readonly #copyModels: Record<StoredCopy, ReturnModelType<typeof SkyBlockMuseum>> = {
    museum: getModelForClass(SkyBlockMuseum),
    garden: getModelForClass(SkyBlockGarden),
  };

  readonly #getPlayerService: () => PlayerService;
  readonly #hypixelService: HypixelService;
  readonly #pricesService: SkyBlockPricesService;
  readonly #resourcesService: SkyBlockResourcesService;
  readonly #leaderboardService: SkyBlockLeaderboardService;
  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(
    getPlayerService: () => PlayerService,
    hypixelService: HypixelService,
    pricesService: SkyBlockPricesService,
    resourcesService: SkyBlockResourcesService,
    leaderboardService: SkyBlockLeaderboardService,
    redis: RedisClient
  ) {
    this.#getPlayerService = getPlayerService;
    this.#hypixelService = hypixelService;
    this.#pricesService = pricesService;
    this.#resourcesService = resourcesService;
    this.#leaderboardService = leaderboardService;
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  get #playerService() {
    return this.#getPlayerService();
  }

  async deletePlayer(uuid: string) {
    await Promise.all([
      this.#profilesModel.deleteOne({ uuid }).exec(),
      this.#leaderboardService.removePlayer(uuid),
    ]);
  }

  async getProfiles(tag: string, cache: CacheLevel): Promise<SkyBlockProfilesView> {
    const { uuid, displayName } = await this.#getPlayer(tag);
    return this.getProfilesFor({ uuid, displayName }, cache);
  }

  async getProfilesFor(player: PlayerRef, cache: CacheLevel): Promise<SkyBlockProfilesView> {
    const { profiles, fetchedAt, stale } = await this.#getPlayerProfiles(player, cache);

    return toProfilesView(player, profiles, { fetchedAt, stale });
  }

  async getProfile(
    tag: string,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profileName?: string
  ): Promise<SkyBlockProfileView> {
    const player = await this.#getPlayer(tag);
    return this.getProfileFor(player, sections, cache, profileName);
  }

  async getProfileFor(
    { ranked, extras, ...player }: SkyBlockPlayer,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profileName?: string,
    { requireGarden = false } = {}
  ): Promise<SkyBlockProfileView> {
    const needs = new Set(sections.flatMap((name) => ALL_SECTIONS[name].needs));
    const reads = {
      items: needs.has("items") ? this.#pricesService.getItems() : undefined,
    };
    const [{ profiles, fetchedAt, stale, fullRank }, prices, items] = await Promise.all([
      this.#getPlayerProfiles(player, cache),
      needs.has("prices") ? this.#pricesService.getPriceMap(reads) : undefined,
      reads.items,
    ]);

    const profile = findProfile(profiles, player.uuid, profileName);
    if (!profile) throw new SkyBlockNotFoundException("profile");
    const member = profile.members[player.uuid];

    const { ready, marketDown } = sortSections(sections, prices, items);
    if (ready.length === 0 && marketDown.length > 0) {
      throw new SkyBlockUnavailableException("market");
    }

    const [museum, garden] = await Promise.all([
      needs.has("museum") && hasMuseum(getGameMode(profile))
        ? this.#getStoredCopy("museum", profile.profile_id, cache).then((museum) => {
            if (museum?.newlyStored && !stale) {
              // The full rank writes the same row without the museum, so this one goes after it.
              void Promise.resolve(fullRank)
                .then(() => this.#rankMembers(player.uuid, profiles, fetchedAt, profile.profile_id))
                .catch((error) => this.#logger.error(error));
            }

            return museum;
          })
        : undefined,
      needs.has("garden")
        ? this.#getStoredCopy("garden", profile.profile_id, cache, { required: requireGarden })
        : undefined,
    ]);

    const input: SectionInput = {
      uuid: player.uuid,
      profile,
      member,
      museum: museum?.data?.[player.uuid],
      garden: garden?.data,
      prices,
      items: items?.parsed,
      rawItems: items?.raw,
      ranked,
    };

    const computed = await Promise.all(
      ready.map(async (name) => {
        const section = await this.#getSection(name, input, fetchedAt, {
          museum: museum?.fetchedAt,
          garden: garden?.fetchedAt,
        });

        return [name, section] as const;
      })
    );

    return {
      ...player,
      fetchedAt,
      stale,
      ...toProfileSummary(profile, player.uuid),
      player: extras,
      member: {
        apiSettings: getApiSettings(profile, member, museum && { members: museum.data }),
        ...Object.fromEntries(computed),
      },
      gardenFetchedAt: garden?.fetchedAt,
      ...(marketDown.length > 0 && { marketDown }),
    };
  }

  async getBingo(tag: string): Promise<PlayerRef & BingoView> {
    const [resource, { uuid, displayName, bingo }] = await Promise.all([
      this.#resourcesService.getBingo(),
      this.#getPlayer(tag).then(async (player) => ({
        ...player,
        bingo: await this.#getPlayerBingo(player.uuid),
      })),
    ]);

    if (!resource) throw new SkyBlockUnavailableException("hypixel");
    return { uuid, displayName, ...toBingoView(resource, bingo) };
  }

  // undefined means a lookup would refetch now.
  getNextRefetchAt(uuid: string): Promise<number | undefined> {
    return this.#getRefetchAt(
      `profiles:${uuid}`,
      this.#profilesModel.findOne({ uuid }, { fetchedAt: true }).exec()
    );
  }

  getNextGardenRefetchAt(profileId: string): Promise<number | undefined> {
    return this.#getRefetchAt(
      `garden:${profileId}`,
      this.#copyModels.garden.findOne({ profileId }, { fetchedAt: true }).exec()
    );
  }

  async #getRefetchAt(key: string, document: Promise<{ fetchedAt: number } | null>) {
    const [stored, failedFor] = await Promise.all([document, this.#redis.pTTL(getFailureKey(key))]);

    if (!stored) return undefined;
    if (isFresh(stored.fetchedAt, CacheLevel.CACHE)) {
      return stored.fetchedAt + STORED_MAX_AGE;
    }

    return failedFor > 0 ? Date.now() + failedFor : undefined;
  }

  async #getPlayerProfiles(player: PlayerRef, cache: CacheLevel) {
    const { profiles, ...stored } = await this.#getStoredProfiles(player.uuid, cache);
    if (!profiles) throw new SkyBlockNotFoundException("skyblock");

    return { profiles, ...stored };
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

  async #getPlayer(tag: string): Promise<SkyBlockPlayer> {
    const player = await this.#playerService.get(tag, CacheLevel.CACHE_ONLY, {
      displayName: true,
      rank: true,
      skyblock: true,
    });
    if (!player) throw new PlayerNotFoundException();
    return toSkyBlockPlayer(player);
  }

  async #getStoredProfiles(
    uuid: string,
    cache: CacheLevel
  ): Promise<{
    profiles: APIData[] | null;
    fetchedAt: number;
    stale: boolean;
    fullRank?: Promise<void>;
  }> {
    const key = `profiles:${uuid}`;
    const stored = await this.#profilesModel.findOne({ uuid }).exec();

    if (stored && isFresh(stored.fetchedAt, cache)) {
      return readProfiles(stored, false);
    }

    if (cache === CacheLevel.CACHE_ONLY) {
      throw new SkyBlockNotFoundException("not_fetched");
    }

    if (stored && (await this.#failedRecently(key, stored.fetchedAt))) {
      return readProfiles(stored, true);
    }

    try {
      const profiles = await this.#hypixelService.getSkyBlockProfiles(uuid);
      const fetchedAt = Date.now();

      const data = await this.#compress(profiles, uuid);
      let fullRank: Promise<void> | undefined;
      if (data) {
        await this.#profilesModel.replaceOne({ uuid }, { uuid, fetchedAt, data }, { upsert: true });
        fullRank = this.#rankMembers(uuid, profiles ?? [], fetchedAt).catch((error) =>
          this.#logger.error(error)
        );
      }

      return { profiles, fetchedAt, stale: false, fullRank };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      if (!stored) throw toUnavailable(error);
      return readProfiles(stored, true);
    }
  }

  async #rankMembers(uuid: string, profiles: APIData[], fetchedAt: number, profileId?: string) {
    const ranked = profileId
      ? profiles.filter((profile) => profile.profile_id === profileId)
      : profiles;

    const items = this.#pricesService.getItems();
    const [players, prices, loaded, museums] = await Promise.all([
      this.#leaderboardService.getKnownPlayers(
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

    const { ready } = sortSections(MEMBER_STATS_SECTIONS, prices, loaded);

    const removed = ranked.flatMap((profile) =>
      Object.keys(profile.members)
        .filter((member) => !isMember(profile, member))
        .map((member) => skyblockStatsId(member, profile.profile_id))
    );

    const rows = await Promise.all(
      ranked.flatMap((profile, index) =>
        Object.entries<APIData>(profile.members)
          .filter(
            ([member]) =>
              isMember(profile, member) && players.has(member) && (!profileId || member === uuid)
          )
          .map(async ([member, raw]): Promise<SkyBlockStatsRow> => {
            const input: SectionInput = {
              uuid: member,
              profile,
              member: raw,
              museum: museums[index]?.data?.[member],
              prices,
              items: loaded?.parsed,
              rawItems: loaded?.raw,
              ranked: isRanked(players.get(member)),
            };

            const computed = await Promise.all(
              ready.map(async (name) => [name, await ALL_SECTIONS[name].compute(input)] as const)
            );
            const view: MemberView = {
              apiSettings: getApiSettings(profile, raw),
              ...Object.fromEntries(computed),
            };

            return {
              uuid: member,
              profileId: profile.profile_id,
              cuteName: profile.cute_name,
              gameMode: getGameMode(profile),
              fetchedAt,
              networthAsOf: view.networth?.pricesAsOf,
              boards: toMemberStats(input, view),
            };
          })
      )
    );

    await this.#leaderboardService.addMembers(
      uuid,
      profiles.map((profile) => profile.profile_id),
      rows,
      removed
    );
  }

  async #getStoredCopy(
    copy: StoredCopy,
    profileId: string,
    cache: CacheLevel,
    { required = false } = {}
  ) {
    const key = `${copy}:${profileId}`;
    const model = this.#copyModels[copy];
    const stored = await model.findOne({ profileId }).exec();

    if (stored && isFresh(stored.fetchedAt, cache)) return readCopy(stored);
    if (cache === CacheLevel.CACHE_ONLY) return;

    if (stored && (await this.#failedRecently(key, stored.fetchedAt))) {
      return readCopy(stored);
    }

    try {
      const data: APIData | null =
        copy === "museum"
          ? (await this.#hypixelService.getSkyBlockMuseum(profileId)).members
          : await this.#hypixelService.getSkyBlockGarden(profileId);
      const fetchedAt = Date.now();

      const compressed = await this.#compress(data, profileId);
      if (compressed) {
        await model.replaceOne(
          { profileId },
          { profileId, fetchedAt, data: compressed },
          { upsert: true }
        );
      }

      return { data, fetchedAt, newlyStored: compressed !== undefined };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      if (!stored && required) throw toUnavailable(error);
      return stored ? readCopy(stored) : undefined;
    }
  }

  async #failedRecently(key: string, storedAt: number) {
    const failed = await this.#redis.exists(getFailureKey(key));
    if (failed) {
      this.#logger.warn(
        `Serving ${key} from ${toIsoTime(storedAt)}: a refetch failed under a minute ago`
      );
    }

    return failed > 0;
  }

  async #recordFailure(key: string, error: Error, storedAt?: number) {
    await this.#redis.set(getFailureKey(key), "1", {
      expiration: { type: "PX", value: FAILURE_BACKOFF },
    });

    const fallback =
      storedAt === undefined ? "no stored copy" : `serving the copy from ${toIsoTime(storedAt)}`;
    this.#logger.warn(`Couldn't refetch ${key}: ${error.message}; ${fallback}`);
  }

  async #compress(response: unknown, id: string) {
    const data = await gzipJson(response);
    if (data.length > MAX_DOCUMENT_BYTES) {
      this.#logger.warn(`Not storing ${id}'s SkyBlock response: ${data.length} bytes gzipped`);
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
