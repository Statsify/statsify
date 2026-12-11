/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createKey, getKey } from "./auth.service.ts";
import { authed } from "../orpc.ts";

export const authRouter = authed.auth.router({
  createKey: authed.auth.createKey.handler(({ input: { name } }) => createKey({ name })),

  getKey: authed.auth.getKey.handler(async ({ input: { query, headers } }) => {
    const keyData = await getKey((query.key ?? headers["x-api-key"])!);

    return {
      success: !!keyData,
      key: keyData,
    };
  }),
});
