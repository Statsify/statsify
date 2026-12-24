/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { getOrThrow } from "../result.ts";
import { getGuild } from "./service.ts";

export const guildsRouter = authed.guilds.router({
  get: authed.guilds.get.handler(async ({ input: { params, query }, context }) => {
    const guild = await getGuild(context, params, query.cache);
    return getOrThrow(guild);
  }),
});
