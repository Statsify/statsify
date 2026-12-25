/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { AppContext } from "../orpc.ts";
import { HypixelUsernameSchema } from "@statsify/contract";

const playerAutocompleteKey = "player:autocomplete";

export async function getPlayerSuggestions(ctx: AppContext, query: string): Promise<string[]> {
  const results = await ctx.redis.ft.sugGet(playerAutocompleteKey, query, {
    FUZZY: query.length > 2,
    MAX: 25,
  });

  return results ?? [];
}

export async function addPlayerSuggestion(ctx: AppContext, username: string) {
  // TODO: use username.length in [3, 16]
  if (!HypixelUsernameSchema.safeParse(username).success) return;

  await ctx.redis.ft.sugAdd(playerAutocompleteKey, username, 1, {
    INCR: true,
  });
}

export async function deletePlayerSuggestion(ctx: AppContext, username: string) {
  await ctx.redis.ft.sugDel(playerAutocompleteKey, username);
}
