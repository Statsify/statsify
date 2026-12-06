/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { os } from "../orpc.ts";

export const authRouter = os.auth.router({
  createKey: os.auth.createKey.handler(({ input: { name }, context }) =>
    context.authService.createKey({ name })
  ),

  getKey: os.auth.getKey.handler(async ({ input: { query, headers }, context }) => {
    const keyData = await context.authService.getKey((query.key ?? headers["x-api-key"])!);

    return {
      success: !!keyData,
      key: keyData,
    };
  }),
});
