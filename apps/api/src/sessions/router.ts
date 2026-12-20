/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { deleteSession, getSession, getSessionAndReset } from "./service.ts";

export const sessionsRouter = authed.sessions.router({
  get: authed.sessions.get.handler(async ({ input: { params, userUuid }, context }) => {
    const player = await getSession(context, params.slug, userUuid);
    return player;
  }),

  reset: authed.sessions.reset.handler(async ({ input: { params }, context }) => {
    const player = await getSessionAndReset(context, params.slug);
    return player;
  }),

  delete: authed.sessions.delete.handler(async ({ input: { params }, context }) => {
    await deleteSession(context, params.id);
  }),
});
