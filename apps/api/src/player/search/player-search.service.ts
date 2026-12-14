/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { redis } from "#redis";

export interface RedisPlayer {
  username: string;
  uuid: string;
}

export async function searchPlayers(query: string): Promise<string[]> {
  const results = await redis.ft.sugGet("player:autocomplete", query, {
    FUZZY: query.length > 2,
    MAX: 25,
  });

  return results ?? [];
}

export async function addPlayerSuggestion(player: RedisPlayer) {
  if (player.username.length < 3 || player.username.length > 16) return;

  await redis.ft.sugAdd("player:autocomplete", player.username, 1, {
    INCR: true,
  });
}

export function deletePlayerSuggestion(username: string) {
  return redis.ft.sugDel("player:autocomplete", username);
}
