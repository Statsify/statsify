/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const autocompleteRouter = authed.autocomplete.router({
  get: authed.autocomplete.get.handler(async ({ input: { type, id, query }, context }) => {
    const names = await context.autocompleteService.suggest(type, id, query);

    return {
      success: true,
      names,
    };
  }),

  addHistory: authed.autocomplete.addHistory.handler(
    async ({ input: { type, id, name }, context }) => {
      await context.autocompleteService.record(type, id, name);
      return { success: true };
    }
  ),

  clearHistory: authed.autocomplete.clearHistory.handler(async ({ input: { query }, context }) => {
    await context.autocompleteService.clear(query.id);
    return { success: true };
  }),
});
