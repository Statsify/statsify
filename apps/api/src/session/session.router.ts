/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { deleteSession, getSession, resetSession } from "./session.service.ts";
import { authed } from "../orpc.ts";

export const sessionRouter = authed.session.router({
  get: authed.session.get.handler(async ({ input: { player: tag, userUuid } }) => {
    const player = await getSession(tag, userUuid);

    return {
      success: !!player,
      player,
    };
  }),

  reset: authed.session.reset.handler(async ({ input: { query } }) => {
    const player = await resetSession(query.player);
    return { success: !!player, player };
  }),

  delete: authed.session.delete.handler(async ({ input: { query } }) => {
    await deleteSession(query.id);
    return { success: true };
  }),
});
