/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { getOrThrow } from "../result.ts";
import { deleteSession, getSession, getSessionAndReset } from "./service.ts";

export const sessionsRouter = authed.sessions.router({
  get: authed.sessions.get.handler(async ({ input: { params, query }, context }) => {
    const player = await getSession(context, params.slug, query.userUuid);
    return getOrThrow(player);
  }),

  reset: authed.sessions.reset.handler(async ({ input: { params }, context }) => {
    const player = await getSessionAndReset(context, params.slug);
    return getOrThrow(player);
  }),

  delete: authed.sessions.delete.handler(async ({ input: { params }, context }) => {
    const result = await deleteSession(context, params.id);
    getOrThrow(result);
  }),
});
