/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { getPlayerSuggestions } from "./service.ts";

export const searchRouter = authed.search.router({
  players: authed.search.players.handler(({ input: { query }, context }) =>
    getPlayerSuggestions(context, query.q)
  ),
});
