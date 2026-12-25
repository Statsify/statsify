/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Player } from "@statsify/schemas";
import { authed } from "../orpc.ts";
import { deletePlayer, getPlayer, getStatus, updatePlayer } from "./service.ts";
import { getOrThrow } from "../result.ts";
import { rankingsHandler } from "../leaderboards/router.ts";
import { playerIdResolver } from "./leaderboards.ts";

export const playersRouter = authed.players.router({
  get: authed.players.get.handler(async ({ input: { params, query }, context }) => {
    const player = await getPlayer(context, params.slug, query.cache);
    return getOrThrow(player);
  }),

  update: authed.players.update.handler(async ({ input: { body }, context }) => {
    await updatePlayer(context, body);
  }),

  delete: authed.players.delete.handler(async ({ input: { params }, context }) => {
    const result = await deletePlayer(context, params.slug);
    getOrThrow(result);
  }),

  status: authed.players.status.handler(async ({ input: { params }, context }) => {
    const status = await getStatus(context, params.slug);
    return getOrThrow(status);
  }),

  rankings: authed.players.rankings.handler(
    rankingsHandler({
      constructor: Player,
      itemInputIdResolver: (ctx, params) => playerIdResolver(ctx, params.slug),
    })
  ),
});
