/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ActiveVerifyCode, VerifyCodeNotFoundError } from "@statsify/contract";
import { minutesToMilliseconds } from "date-fns";
import { nullableToResult } from "../result.ts";
import { randomInt } from "node:crypto";
import type { AppContext } from "../orpc.ts";
import type { Result } from "neverthrow";

const VERIFY_CODE_LIFETIME = minutesToMilliseconds(5);

const codeKey = (code: number | string) => `verify-code:${code}`;
const playerKey = (uuid: string) => `verify-code:player:${uuid}`;

export async function getOrCreateVerifyCode(
  ctx: AppContext,
  uuid: string
): Promise<ActiveVerifyCode> {
  const [code, expiresAt] = await ctx.redis
    .multi()
    .get(playerKey(uuid))
    .pExpireTime(playerKey(uuid))
    .execAsPipelineTyped();

  if (code) return { code, expiresAt };

  return createVerifyCode(ctx, uuid);
}

async function createVerifyCode(ctx: AppContext, uuid: string): Promise<ActiveVerifyCode> {
  const code = randomInt(1000, 10_000).toString();
  const expiresAt = Date.now() + VERIFY_CODE_LIFETIME;
  const expiration = { type: "PXAT", value: expiresAt } as const;

  const saved = await ctx.redis.set(codeKey(code), uuid, { condition: "NX", expiration });

  if (!saved) return createVerifyCode(ctx, uuid);

  await ctx.redis.set(playerKey(uuid), code, { expiration });

  return { code, expiresAt };
}

export async function redeemVerifyCode(
  ctx: AppContext,
  code: number
): Promise<Result<string, VerifyCodeNotFoundError>> {
  const uuid = await ctx.redis.getDel(codeKey(code));
  if (uuid) await ctx.redis.del(playerKey(uuid));

  return nullableToResult(uuid, () => new VerifyCodeNotFoundError());
}
