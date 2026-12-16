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
import { Logger } from "@statsify/logger";
import { SkyBlockNotFoundException, SkyBlockUnavailableException } from "@statsify/api-client";
import { Worker } from "node:worker_threads";
import { gunzipJson } from "./zip.ts";
import type { RebuildRequest, RebuildResult } from "./skyblock-prices.worker.ts";
import type { APIData } from "@statsify/util";
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import {
  type Copy,
  FAILURE_BACKOFF,
  type SkyBlockCopiesService,
} from "./skyblock-copies.service.ts";
import type { SkyBlockSearchService } from "./search/skyblock-search.service.ts";

const PRICES_KEY = "skyblock:prices";
const LOCK_KEY = "skyblock:prices:lock";
const BAZAAR_KEY = "skyblock:bazaar";
const ITEMS_KEY = "skyblock:resource:items";
const WORKER_URL = new URL("skyblock-prices.worker.ts", import.meta.url);

const PRICES_MAX_AGE = 15 * 60_000;
const BAZAAR_MAX_AGE = 60_000;
const ITEMS_MAX_AGE = 12 * 60 * 60_000;
const PRICES_LOCK_TIMEOUT = 300_000;
const WORKER_HEAP_LIMIT_MB = 128;

const binCount = (map: PriceMap) =>
  Object.values(map.entries).filter(({ source }) => source === "bin").length;

interface LoadedItems {
  raw: APIData;
  parsed: ItemsResource;
}

interface MarketReads {
  bazaar?: Promise<Bazaar | undefined>;
  items?: Promise<LoadedItems | undefined>;
}

export class SkyBlockPricesService {
  readonly #logger = new Logger("SkyBlockPricesService");
  #map?: PriceMap;
  #rebuilding?: Promise<void>;
  #bazaar?: Copy<Bazaar>;
  #items?: Copy<APIData>;
  #loadedItems?: LoadedItems;
  #worker?: Worker;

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

  async getPriceMap(reads: MarketReads = {}): Promise<PriceMap | undefined> {
    const asOf = Number(await this.#redis.hGet(PRICES_KEY, "asOf"));
    if (asOf > (this.#map?.asOf ?? 0)) {
      const data = await this.#buffers.hGet(PRICES_KEY, "data");
      if (data) this.#map = await gunzipJson<PriceMap>(data);
    }

    if (!this.#map || Date.now() - this.#map.asOf > PRICES_MAX_AGE) {
      this.#rebuilding ??= this.#rebuild(reads)
        .catch((error) => this.#logger.error(error))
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
    const reads = { bazaar: this.#getBazaar(), items: this.getItems() };
    const [map, bazaar, loaded] = await Promise.all([
      this.getPriceMap(reads),
      reads.bazaar,
      reads.items,
    ]);
    if (!map || !bazaar || !loaded) {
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
      fetch: () => this.#hypixelService.getSkyBlockBazaar().then(parseBazaar),
      last: this.#bazaar,
    });

    return this.#bazaar?.value;
  }

  async #rebuild(reads: MarketReads) {
    const lock = await this.#redis.set(LOCK_KEY, "1", {
      condition: "NX",
      expiration: { type: "PX", value: PRICES_LOCK_TIMEOUT },
    });
    if (lock === null) return;

    await this.#buildAndStore(reads).catch(async (error: unknown) => {
      await this.#redis.pExpire(LOCK_KEY, FAILURE_BACKOFF);
      throw error;
    });
  }

  async #buildAndStore(reads: MarketReads) {
    const [bazaar, loaded] = await Promise.all([
      reads.bazaar ?? this.#getBazaar(),
      reads.items ?? this.getItems(),
    ]);
    if (!bazaar || !loaded) {
      throw new Error("no bazaar or items resource to build prices with");
    }

    const result = await this.#build({
      timeout: SKYBLOCK_TIMEOUT,
      bazaar,
      items: loaded.parsed,
    });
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
    await this.#searchService.update(map, loaded.parsed);
  }

  #build(request: RebuildRequest): Promise<RebuildResult> {
    const worker = (this.#worker ??= new Worker(WORKER_URL, {
      resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_LIMIT_MB },
    }));
    worker.unref();

    return new Promise((resolve, reject) => {
      const fail = (error: Error) => {
        this.#worker = undefined;
        reject(error);
      };

      const exit = (code: number) => fail(new Error(`the price worker exited with code ${code}`));

      worker.once("error", fail);
      worker.once("exit", exit);
      worker.once("message", (result: RebuildResult) => {
        worker.off("error", fail);
        worker.off("exit", exit);
        resolve(result);
      });

      worker.postMessage(request);
    });
  }
}
