/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ItemMatch, type ItemsResource, type PriceMap, describeKey } from "@statsify/skyblock";
import type { RedisClient } from "#redis";

const AUTOCOMPLETE_KEY = "skyblock:items:autocomplete";
const AUTOCOMPLETE_LIMIT = 25;

export class SkyBlockSearchService {
  readonly #redis: RedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
  }

  async get(query: string): Promise<ItemMatch[]> {
    const suggestions = await this.#redis.ft.sugGetWithPayloads(AUTOCOMPLETE_KEY, query, {
      FUZZY: true,
      MAX: AUTOCOMPLETE_LIMIT,
    });

    return (suggestions ?? [])
      .flatMap(({ suggestion, payload }) =>
        (JSON.parse(payload) as Omit<ItemMatch, "name">[]).map((key) => ({
          ...key,
          name: suggestion,
        }))
      )
      .slice(0, AUTOCOMPLETE_LIMIT);
  }

  async update(map: PriceMap, items: ItemsResource) {
    const next = `${AUTOCOMPLETE_KEY}:next`;
    const pipeline = this.#redis.multi().del(next);

    const described = Object.keys(map.entries)
      .map((key) => describeKey(key, items))
      .filter((view) => view !== undefined);

    // Redis keeps one suggestion per name, and the payload lists every key.
    for (const [name, keys] of Map.groupBy(described, ({ name }) => name)) {
      const payload = JSON.stringify(keys.map(({ id }) => ({ id })));
      pipeline.ft.sugAdd(next, name, 1, { PAYLOAD: payload });
    }

    await pipeline.rename(next, AUTOCOMPLETE_KEY).execAsPipeline();
  }
}
