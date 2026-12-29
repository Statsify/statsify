/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { getOrCreateVerifyCode } from "./service.ts";

export const verifyCodesRouter = authed.verifyCodes.router({
  create: authed.verifyCodes.create.handler(({ input: { body }, context }) =>
    getOrCreateVerifyCode(context, body.uuid)
  ),
});
