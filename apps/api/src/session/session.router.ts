/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { os } from "../orpc.ts";

export const sessionRouter = os.session.router({
  get: os.session.get.handler(async ({ input: { player: tag, userUuid }, context }) => {
    const player = await context.sessionService.get(tag, userUuid);

    return {
      success: !!player,
      player,
    };
  }),

  reset: os.session.reset.handler(async ({ input: { query }, context }) => {
    const player = await context.sessionService.getAndReset(query.player);
    return { success: !!player, player };
  }),

  delete: os.session.delete.handler(async ({ input: { query }, context }) => {
    await context.sessionService.delete(query.id);
    return { success: true };
  }),
});
