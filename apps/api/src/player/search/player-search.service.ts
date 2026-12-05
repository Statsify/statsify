/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/nestjs";
import { InjectRedis, type RedisClient } from "#redis";
import { Injectable } from "@nestjs/common";
import { setRequestError } from "@statsify/logger";

const REDI_SEARCH_NOT_INSTALLED =
  "This error was most likely caused because RediSearch is not installed.";

export interface RedisPlayer {
  username: string;
  uuid: string;
}

@Injectable()
export class PlayerSearchService {
  private readonly redis: RedisClient;

  constructor(@InjectRedis() redis: RedisClient) {
    this.redis = redis;
  }

  async get(query: string): Promise<string[]> {
    try {
      return (await Sentry.startSpan({ op: "redis", name: "search players" }, () =>
        this.redis.call(
          "FT.SUGGET",
          "player:autocomplete",
          query,
          ...(query.length > 2 ? ["FUZZY"] : []),
          "MAX",
          "25"
        )
      )) as string[];
    } catch (e) {
      setRequestError(new Error(REDI_SEARCH_NOT_INSTALLED, { cause: e }));

      return [];
    }
  }

  async add(player: RedisPlayer) {
    if (player.username.length < 3 || player.username.length > 16) return;

    try {
      await this.redis.call("FT.SUGADD", "player:autocomplete", player.username, "1", "INCR");
    } catch (e) {
      setRequestError(new Error(REDI_SEARCH_NOT_INSTALLED, { cause: e }));
    }
  }

  delete(name: string) {
    return this.redis.call("FT.SUGDEL", "player:autocomplete", name).catch((e) => {
      setRequestError(new Error(REDI_SEARCH_NOT_INSTALLED, { cause: e }));
    });
  }
}
