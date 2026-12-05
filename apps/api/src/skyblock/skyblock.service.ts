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
import {
  FAILURE_BACKOFF,
  type SkyBlockPricesService,
  getFailureKey,
} from "./skyblock-prices.service.ts";
import { type HypixelService, HypixelThrottledError, HypixelUnavailableError } from "#hypixel";
import { ALL_SECTIONS } from "@statsify/skyblock/networth";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { Logger } from "@statsify/logger";
import { SkyBlockGarden, SkyBlockMuseum, SkyBlockProfiles } from "@statsify/schemas";
import { findProfile, getApiSettings, toProfileSummary, toProfilesView } from "@statsify/skyblock";
import { getModelForClass } from "@typegoose/typegoose";
import { gunzipJson, gzipJson } from "./zip.ts";
import type {
  MemberView,
  PlayerRef,
  SectionInput,
  SkyBlockProfileView,
  SkyBlockProfilesView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { APIData } from "@statsify/util";
import type { PlayerService } from "#player";

const STORED_MAX_AGE = 300_000;
const LIVE_MAX_AGE = 60_000;
const SECTION_CACHE_SECONDS = 300;
// Bump it when a section's shape changes.
const SECTION_VERSION = 4;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const STORED_COPIES = ["museum", "garden"] as const;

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

const readProfiles = async ({ data, fetchedAt }: SkyBlockProfiles, stale: boolean) => ({
  profiles: await gunzipJson<APIData[] | null>(data),
  fetchedAt,
  stale,
});

const readMuseum = async ({ data, fetchedAt }: SkyBlockMuseum) => ({
  museum: { members: await gunzipJson<APIData>(data) },
  fetchedAt,
});

const readGarden = async ({ data, fetchedAt }: SkyBlockGarden) => ({
  garden: await gunzipJson<APIData | null>(data),
  fetchedAt,
});

export class SkyBlockService {
  readonly #logger = new Logger("SkyBlockService");
  readonly #profilesModel = getModelForClass(SkyBlockProfiles);
  readonly #museumModel = getModelForClass(SkyBlockMuseum);
  readonly #gardenModel = getModelForClass(SkyBlockGarden);

  readonly #playerService: PlayerService;
  readonly #hypixelService: HypixelService;
  readonly #pricesService: SkyBlockPricesService;
  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(
    playerService: PlayerService,
    hypixelService: HypixelService,
    pricesService: SkyBlockPricesService,
    redis: RedisClient
  ) {
    this.#playerService = playerService;
    this.#hypixelService = hypixelService;
    this.#pricesService = pricesService;
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  async getProfiles(tag: string, cache: CacheLevel): Promise<SkyBlockProfilesView> {
    return this.getProfilesFor(await this.#getPlayer(tag), cache);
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
    player: PlayerRef,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profileName?: string,
    { requireGarden = false } = {}
  ): Promise<SkyBlockProfileView> {
    const needs = new Set(sections.flatMap((name) => ALL_SECTIONS[name].needs));
    const reads = {
      items: needs.has("items") ? this.#pricesService.getItems() : undefined,
    };
    const [{ profiles, fetchedAt, stale }, prices, items] = await Promise.all([
      this.#getPlayerProfiles(player, cache),
      needs.has("prices") ? this.#pricesService.getPriceMap(reads) : undefined,
      reads.items,
    ]);

    const profile = findProfile(profiles, player.uuid, profileName);
    if (!profile) throw new SkyBlockNotFoundException("profile");
    const member = profile.members[player.uuid];

    const ready: SkyBlockSection[] = [];
    const marketDown: SkyBlockSection[] = [];
    for (const name of sections) {
      const sectionNeeds = ALL_SECTIONS[name].needs;
      const missesMarket =
        (!prices && sectionNeeds.includes("prices")) || (!items && sectionNeeds.includes("items"));

      if (missesMarket) marketDown.push(name);
      else ready.push(name);
    }

    if (ready.length === 0 && marketDown.length > 0) {
      throw new SkyBlockUnavailableException("market");
    }

    const [museum, garden] = await Promise.all([
      needs.has("museum") ? this.#getMuseum(profile.profile_id, cache) : undefined,
      needs.has("garden") ? this.#getGarden(profile.profile_id, cache, requireGarden) : undefined,
    ]);

    const input: SectionInput = {
      uuid: player.uuid,
      profile,
      member,
      museum: museum?.museum.members?.[player.uuid],
      garden: garden?.garden,
      prices,
      items: items?.parsed,
      rawItems: items?.raw,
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
      member: {
        apiSettings: getApiSettings(profile, member, museum?.museum),
        ...Object.fromEntries(computed),
      },
      gardenFetchedAt: garden?.fetchedAt,
      ...(marketDown.length > 0 && { marketDown }),
    };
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
      this.#gardenModel.findOne({ profileId }, { fetchedAt: true }).exec()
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
    const { profiles, fetchedAt, stale } = await this.#getStoredProfiles(player.uuid, cache);
    if (!profiles) throw new SkyBlockNotFoundException("skyblock");

    return { profiles, fetchedAt, stale };
  }

  async #getPlayer(tag: string): Promise<PlayerRef> {
    const player = await this.#playerService.get(tag, CacheLevel.CACHE_ONLY, {
      uuid: true,
      displayName: true,
    });
    if (!player) throw new PlayerNotFoundException();

    const { uuid, displayName } = player;
    return { uuid, displayName };
  }

  async #getStoredProfiles(uuid: string, cache: CacheLevel) {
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
      if (data) {
        await this.#profilesModel.replaceOne({ uuid }, { uuid, fetchedAt, data }, { upsert: true });
      }

      return { profiles, fetchedAt, stale: false };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      if (!stored) throw toUnavailable(error);
      return readProfiles(stored, true);
    }
  }

  async #getMuseum(profileId: string, cache: CacheLevel) {
    const key = `museum:${profileId}`;
    const stored = await this.#museumModel.findOne({ profileId }).exec();

    if (stored && isFresh(stored.fetchedAt, cache)) return readMuseum(stored);
    if (cache === CacheLevel.CACHE_ONLY) return;

    if (stored && (await this.#failedRecently(key, stored.fetchedAt))) {
      return readMuseum(stored);
    }

    try {
      const museum = await this.#hypixelService.getSkyBlockMuseum(profileId);
      const fetchedAt = Date.now();

      const data = await this.#compress(museum.members, profileId);
      if (data) {
        await this.#museumModel.replaceOne(
          { profileId },
          { profileId, fetchedAt, data },
          { upsert: true }
        );
      }

      return { museum, fetchedAt };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      return stored ? readMuseum(stored) : undefined;
    }
  }

  async #getGarden(profileId: string, cache: CacheLevel, required: boolean) {
    const key = `garden:${profileId}`;
    const stored = await this.#gardenModel.findOne({ profileId }).exec();

    if (stored && isFresh(stored.fetchedAt, cache)) return readGarden(stored);
    if (cache === CacheLevel.CACHE_ONLY) return;

    if (stored && (await this.#failedRecently(key, stored.fetchedAt))) {
      return readGarden(stored);
    }

    try {
      const garden = await this.#hypixelService.getSkyBlockGarden(profileId);
      const fetchedAt = Date.now();

      const data = await this.#compress(garden, profileId);
      if (data) {
        await this.#gardenModel.replaceOne(
          { profileId },
          { profileId, fetchedAt, data },
          { upsert: true }
        );
      }

      return { garden, fetchedAt };
    } catch (error) {
      if (!(error instanceof HypixelUnavailableError)) throw error;

      await this.#recordFailure(key, error, stored?.fetchedAt);
      if (!stored && required) throw toUnavailable(error);
      return stored ? readGarden(stored) : undefined;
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
    copies: Partial<Record<(typeof STORED_COPIES)[number], number>>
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
