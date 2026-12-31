/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type Bazaar,
  type ItemsResource,
  type PriceMap,
  type PriceView,
  describeKey,
  parseBazaar,
  parseItemsResource,
  toPriceView,
} from "@statsify/skyblock";
import { type HypixelService, SKYBLOCK_TIMEOUT } from "#hypixel";
import { SkyBlockNotFoundException, SkyBlockUnavailableException } from "@statsify/api-client";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { gunzipJson } from "./zip.ts";
import type { RebuildRequest, RebuildResult } from "./skyblock-prices.worker.ts";
import type { APIData } from "@statsify/util";
import { hoursToMilliseconds, minutesToMilliseconds } from "date-fns";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { rootLogger } from "../logger.ts";
import {
  type Copy,
  FAILURE_BACKOFF,
  type SkyBlockCopiesService,
  logFailure,
} from "./skyblock-copies.service.ts";
import type { SkyBlockSearchService } from "./search/skyblock-search.service.ts";

const PRICES_KEY = "skyblock:prices";
const LOCK_KEY = "skyblock:prices:lock";
const BAZAAR_KEY = "skyblock:bazaar";
const ITEMS_KEY = "skyblock:resource:items";
const WORKER_URL = new URL("skyblock-prices.worker.ts", import.meta.url);

const PRICES_MAX_AGE = minutesToMilliseconds(15);
const BAZAAR_MAX_AGE = 60_000;
const ITEMS_MAX_AGE = hoursToMilliseconds(12);
const PRICES_LOCK_TIMEOUT = 300_000;
const WORKER_HEAP_LIMIT_MB = 128;

const logger = rootLogger.child({ context: "SkyBlockPricesService" });

const binCount = (map: PriceMap) =>
  Object.values(map.entries).filter(({ source }) => source === "bin").length;

interface LoadedItems {
  raw: APIData;
  parsed: ItemsResource;
}

export class SkyBlockPricesService {
  #map?: PriceMap;
  #rebuilding?: Promise<void>;
  #bazaar?: Copy<Bazaar>;
  #items?: Copy<APIData>;
  #loadedItems?: LoadedItems;

  readonly #hypixelService: HypixelService;
  readonly #searchService: SkyBlockSearchService;
  readonly #copiesService: SkyBlockCopiesService;
  readonly #redis: RedisClient;
  readonly #buffers: BufferRedisClient;

  constructor(
    hypixelService: HypixelService,
    searchService: SkyBlockSearchService,
    copiesService: SkyBlockCopiesService,
    redis: RedisClient
  ) {
    this.#hypixelService = hypixelService;
    this.#searchService = searchService;
    this.#copiesService = copiesService;
    this.#redis = redis;
    this.#buffers = withBuffers(redis);
  }

  async getPriceMap(items: LoadedItems): Promise<PriceMap | undefined> {
    const asOf = Number(await this.#redis.hGet(PRICES_KEY, "asOf"));

    if (asOf > (this.#map?.asOf ?? 0)) {
      const data = await this.#buffers.hGet(PRICES_KEY, "data");
      if (data) this.#map = await gunzipJson<PriceMap>(data);
    }

    if (!this.#map || Date.now() - this.#map.asOf > PRICES_MAX_AGE) {
      this.#rebuilding ??= this.#rebuild(items)
        .catch((error) => logFailure(error, logger))
        .finally(() => (this.#rebuilding = undefined));
      if (!this.#map) await this.#rebuilding;
    }

    return this.#map;
  }

  async getItems(): Promise<LoadedItems | undefined> {
    this.#items = await this.#copiesService.get(ITEMS_KEY, {
      maxAge: ITEMS_MAX_AGE,
      fetch: () => this.#hypixelService.getSkyBlockItems(),
      last: this.#items,
    });

    const raw = this.#items?.value;

    if (raw && raw !== this.#loadedItems?.raw) {
      this.#loadedItems = { raw, parsed: parseItemsResource(raw) };
    }

    return this.#loadedItems;
  }

  async getPrice(item: string): Promise<PriceView> {
    const loaded = await this.getItems();
    const map = loaded && (await this.getPriceMap(loaded));
    const bazaar = map && (await this.#getBazaar());

    if (!map || !bazaar) {
      throw new SkyBlockUnavailableException("market");
    }

    const id = describeKey(item, loaded.parsed)
      ? item
      : (await this.#searchService.get(item))[0]?.id;

    if (id === undefined) throw new SkyBlockNotFoundException("item");

    const price = toPriceView(id, map, bazaar, loaded.parsed);

    if (price) return price;

    const described = describeKey(id, loaded.parsed);
    throw new SkyBlockNotFoundException(described ? "price" : "item", described?.name);
  }

  async #getBazaar(): Promise<Bazaar | undefined> {
    this.#bazaar = await this.#copiesService.get(BAZAAR_KEY, {
      maxAge: BAZAAR_MAX_AGE,
      fetch: () => this.#fetchBazaar(),
      last: this.#bazaar,
    });

    return this.#bazaar?.value;
  }

  async #fetchBazaar(): Promise<Bazaar> {
    return parseBazaar(await this.#hypixelService.getSkyBlockBazaar());
  }

  async #rebuild(items: LoadedItems) {
    const lock = await this.#redis.set(LOCK_KEY, "1", {
      condition: "NX",
      expiration: { type: "PX", value: PRICES_LOCK_TIMEOUT },
    });

    if (lock === null) return;

    await this.#buildAndStore(items).catch(async (error: unknown) => {
      await this.#redis.pExpire(LOCK_KEY, FAILURE_BACKOFF);
      throw error;
    });
  }

  async #buildAndStore({ parsed: items }: LoadedItems) {
    this.#bazaar = await this.#copiesService.store(BAZAAR_KEY, await this.#fetchBazaar());

    const { value: bazaar } = this.#bazaar;
    const request: RebuildRequest = { timeout: SKYBLOCK_TIMEOUT, bazaar, items };
    const worker = new Worker(WORKER_URL, {
      workerData: request,
      resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_LIMIT_MB },
    });
    worker.unref();
    const [result]: RebuildResult[] = await once(worker, "message");

    if ("error" in result) throw result.error;

    const data = Buffer.from(result.data);
    const map = await gunzipJson<PriceMap>(data);

    const bins = binCount(map);
    const previous = this.#map ? binCount(this.#map) : 0;

    if (bins < previous / 2) {
      throw new Error(`a rebuild priced ${bins} BIN keys, the last map ${previous}`);
    }

    await this.#redis.hSet(PRICES_KEY, { data, asOf: result.asOf });
    this.#map = map;
    await this.#searchService.update(map, items);
  }
}
