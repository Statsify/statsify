/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { MAX_AUTOCOMPLETE_CHOICES, MAX_PLAYER_NAME_LENGTH } from "@statsify/api-client";
import type { RedisClient } from "#redis";

export interface RedisPlayer {
  username: string;
  uuid: string;
}

export class PlayerSearchService {
  readonly #redis: RedisClient;

  constructor(redis: RedisClient) {
    this.#redis = redis;
  }

  async get(query: string): Promise<string[]> {
    const results = await this.#redis.ft.sugGet("player:autocomplete", query, {
      FUZZY: query.length > 2,
      MAX: MAX_AUTOCOMPLETE_CHOICES,
    });

    return results ?? [];
  }

  async add(player: RedisPlayer) {
    if (player.username.length < 3 || player.username.length > MAX_PLAYER_NAME_LENGTH) return;

    await this.#redis.ft.sugAdd("player:autocomplete", player.username, 1, {
      INCR: true,
    });
  }

  delete(name: string) {
    return this.#redis.ft.sugDel("player:autocomplete", name);
  }
}
