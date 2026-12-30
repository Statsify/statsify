/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const sessionRouter = authed.session.router({
  get: authed.session.get.handler(async ({ input: { player: tag, userUuid }, context }) => {
    const { player, hypixelUnavailable } = await context.sessionService.get(tag, userUuid);

    return {
      success: !!player,
      player,
      hypixelUnavailable,
    };
  }),

  reset: authed.session.reset.handler(async ({ input: { query }, context }) => {
    const player = await context.sessionService.getAndReset(query.player);
    return { success: !!player, player };
  }),

  delete: authed.session.delete.handler(async ({ input: { query }, context }) => {
    await context.sessionService.delete(query.id);
    return { success: true };
  }),
});
