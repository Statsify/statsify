/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const authRouter = authed.auth.router({
  createKey: authed.auth.createKey.handler(({ input: { name }, context }) =>
    context.authService.createKey({ name })
  ),

  getKey: authed.auth.getKey.handler(async ({ input: { query, headers }, context }) => {
    const keyData = await context.authService.getKey((query.key ?? headers["x-api-key"])!);

    return {
      success: !!keyData,
      key: keyData,
    };
  }),
});
