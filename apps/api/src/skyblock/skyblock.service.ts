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
import { type HypixelService, HypixelThrottledError, HypixelUnavailableError } from "#hypixel";
import { ALL_SECTIONS } from "@statsify/skyblock/networth";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import {
  type PlayerSkyBlock,
  SkyBlockGarden,
  SkyBlockMuseum,
  SkyBlockProfiles,
} from "@statsify/schemas";
import {
  getProfileDetails,
  getProfileSummaries,
  hasMuseum,
  selectProfile,
} from "@statsify/skyblock";
import { type ReturnModelType, getModelForClass, type types } from "@typegoose/typegoose";
import { gunzipJson, gzipJson } from "./zip.ts";
import { rootLogger } from "../logger.ts";
import type {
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
import type { SkyBlockPricesService } from "./skyblock-prices.service.ts";

const STORED_MAX_AGE = 300_000;
const LIVE_MAX_AGE = 60_000;
const SECTION_CACHE_SECONDS = 300;
// Bump it when a section's shape changes.
const SECTION_VERSION = 5;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const STORED_COPIES = ["museum", "garden"] as const;

type StoredCopy = (typeof STORED_COPIES)[number];

const logger = rootLogger.child({ context: "SkyBlockService" });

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
});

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

  async getProfile(
    tag: string,
    sections: SkyBlockSection[],
    cache: CacheLevel,
    profileName?: string
  ): Promise<SkyBlockProfileView> {
    const needs = new Set(sections.flatMap((name) => ALL_SECTIONS[name].needs));
    const [{ player, profiles, fetchedAt }, market] = await Promise.all([
      this.#getPlayerProfiles(tag, cache),
      this.#getMarket(needs),
    ]);

    const { uuid, displayName, ranked, skyblock } = player;
    const summaries = getProfileSummaries(profiles, uuid);
    const summary = selectProfile(summaries, profileName);

    if (!summary) {
      throw new SkyBlockNotFoundException(profileName === undefined ? "skyblock" : "profile");
    }

    if (!isLoaded(market, needs)) {
      throw new SkyBlockUnavailableException("market");
    }

    const profile = profiles.find(({ profile_id }) => profile_id === summary.id)!;
    const { museum, garden } = await this.#getStoredCopies(summary, sections, cache);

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

    if (!stored?.value) throw new SkyBlockNotFoundException("skyblock");

    return { player, profiles: stored.value, fetchedAt: stored.fetchedAt };
  }

  async #getPlayer(tag: string, cache: CacheLevel): Promise<SkyBlockPlayer> {
    const player = await this.#playerService.get(tag, cache, {
      displayName: true,
      rank: true,
      skyblock: true,
    });

    if (!player) throw new PlayerNotFoundException();

    const { uuid, displayName, rank = "DEFAULT", skyblock } = player;

    return { uuid, displayName, ranked: rank !== "DEFAULT", skyblock };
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

      return { value, fetchedAt };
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
