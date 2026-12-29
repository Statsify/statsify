/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authed } from "../auth.ts";
import { UuidSchema } from "../inputs.ts";
import { openapi } from "@orpc/openapi";
import { type } from "@orpc/contract";
import { z } from "zod";

export interface ActiveVerifyCode {
  code: string;
  expiresAt: number;
}

export const verifyCodes = {
  create: authed({ weight: 1, role: AuthRole.ADMIN })
    .meta(openapi({ method: "POST", path: "/verify-codes" }))
    .input(z.object({ body: z.object({ uuid: UuidSchema }) }))
    .output(type<ActiveVerifyCode>()),
};
