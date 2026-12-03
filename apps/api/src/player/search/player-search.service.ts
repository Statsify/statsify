/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { InjectRedis } from "#redis";
import { Injectable } from "@nestjs/common";
import { Logger } from "@statsify/logger";
import { MAX_PLAYER_NAME_LENGTH } from "@statsify/api-client";
import { Redis } from "ioredis";

const REDI_SEARCH_NOT_INSTALLED =
  "This error was most likely caused because RediSearch is not installed.";

export interface RedisPlayer {
  username: string;
  uuid: string;
}

@Injectable()
export class PlayerSearchService {
  #logger = new Logger("PlayerSearchService");

  readonly #redis: Redis;

  constructor(@InjectRedis() redis: Redis) {
    this.#redis = redis;
  }

  async get(query: string): Promise<string[]> {
    try {
      return (await this.#redis.call(
        "FT.SUGGET",
        "player:autocomplete",
        query,
        "FUZZY",
        "MAX",
        "25"
      )) as string[];
    } catch (e) {
      this.#logger.error(e);
      this.#logger.error(REDI_SEARCH_NOT_INSTALLED);

      return [];
    }
  }

  async add(player: RedisPlayer) {
    if (player.username.length < 3 || player.username.length > MAX_PLAYER_NAME_LENGTH) return;

    try {
      await this.#redis.call(
        "FT.SUGADD",
        "player:autocomplete",
        player.username,
        "1",
        "INCR"
      );
    } catch (e) {
      this.#logger.error(e);
      this.#logger.error(REDI_SEARCH_NOT_INSTALLED);
    }
  }

  delete(name: string) {
    return this.#redis.call("FT.SUGDEL", "player:autocomplete", name).catch((e) => {
      this.#logger.error(e);
      this.#logger.error(REDI_SEARCH_NOT_INSTALLED);
    });
  }
}
