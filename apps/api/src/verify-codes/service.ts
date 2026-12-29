/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { VERIFY_CODE_LIFETIME_SECONDS } from "@statsify/schemas";
import { addSeconds } from "date-fns";
import { randomInt } from "node:crypto";
import type { ActiveVerifyCode } from "@statsify/contract";
import type { AppContext } from "../orpc.ts";

export async function getOrCreateVerifyCode(
  ctx: AppContext,
  uuid: string
): Promise<ActiveVerifyCode> {
  const newCode = await generateCode(ctx);

  const { code, expireAt: createdAt } = await ctx.verifyCodes
    .findOneAndUpdate({ uuid }, { $setOnInsert: { code: newCode } }, { upsert: true, new: true })
    .lean()
    .exec();

  return { code, expiresAt: addSeconds(createdAt, VERIFY_CODE_LIFETIME_SECONDS).getTime() };
}

const createCode = () => randomInt(1000, 10_000).toString();

async function generateCode(ctx: AppContext) {
  let code = createCode();

  // Make sure the code is unique by serially checking if each generated code already exists
  // oxlint-disable-next-line no-await-in-loop
  while (await ctx.verifyCodes.exists({ code }).lean().exec()) {
    code = createCode();
  }

  return code;
}
