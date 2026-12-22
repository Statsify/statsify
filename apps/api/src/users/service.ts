/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { User } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { config } from "@statsify/config";
import { getLogoPath } from "@statsify/assets";
import { readFile, rm, writeFile } from "node:fs/promises";
import {
  UserSearchBy,
  type UserInput,
  VerifyBy,
  type VerifyInput,
  VerifyCodeNotFoundError,
  UserNotFoundError,
  BadgeNotFoundError,
} from "@statsify/contract";
import type { AppContext } from "../orpc.ts";
import { Result } from "typescript-result";

const mediaRoute = await config("api.mediaRoot");

function userFilter(input: UserInput) {
  switch (input.kind) {
    case UserSearchBy.DiscordId:
      return { id: input.id };
    case UserSearchBy.Uuid:
      return { uuid: input.id };
  }
}

function nullableToResult<T, E>(value: T | null | undefined, onNull: () => E) {
  if (value === null || value === undefined) {
    return Result.error(onNull());
  }

  return Result.ok(value);
}

export async function getUser(
  ctx: AppContext,
  input: UserInput
): Promise<Result<User, UserNotFoundError>> {
  const user = await ctx.users.findOne(userFilter(input)).lean().exec();
  return nullableToResult(user, () => new UserNotFoundError());
}

export async function updateUser(
  ctx: AppContext,
  input: UserInput,
  update: Partial<User>
): Promise<Result<User, UserNotFoundError>> {
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { $set: flatten(update) })
    .lean()
    .exec();

  return nullableToResult(user, () => new UserNotFoundError());
}

const badgePathForId = (id: string) => `${mediaRoute}/badges/${id}.png`;

function badgePath(user: User): string | undefined {
  if (user.hasBadge && User.isGold(user)) {
    return badgePathForId(user.id);
  } else if (user.tier) {
    return getLogoPath(user);
  } else if (user.uuid) {
    return getLogoPath("verified", 28);
  }

  return undefined;
}

export async function getBadge(
  ctx: AppContext,
  input: UserInput
): Promise<Result<Buffer, BadgeNotFoundError | UserNotFoundError>> {
  return Result.gen(async function* () {
    const user = yield* await getUser(ctx, input);
    const path = badgePath(user);

    if (!path) return Result.error(new BadgeNotFoundError());

    return readFile(path);
  });
}

export async function updateBadge(
  ctx: AppContext,
  input: UserInput,
  badge: Buffer
): Promise<Result<void, UserNotFoundError>> {
  // TODO: check permissions if user can set a badge
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { hasBadge: true }, { projection: { id: true } })
    .lean()
    .exec();

  if (!user) return Result.error(new UserNotFoundError());

  await writeFile(badgePathForId(user.id), badge);

  return Result.ok();
}

export async function deleteBadge(
  ctx: AppContext,
  input: UserInput
): Promise<Result<void, UserNotFoundError>> {
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { hasBadge: false })
    .lean()
    .exec();

  if (!user) return Result.error(new UserNotFoundError());

  await rm(badgePathForId(user.id), { force: true });

  return Result.ok();
}

export async function verifyUser(
  ctx: AppContext,
  input: VerifyInput
): Promise<Result<User, VerifyCodeNotFoundError>> {
  return Result.gen(async function* () {
    const uuid = yield* await getUuidFromVerifyInput(ctx, input);

    // Unverify anyone previously linked to this uuid
    await ctx.users
      .updateMany({ uuid }, { $unset: { uuid: "" } })
      .lean()
      .exec();

    // Link the discord id to the uuid
    const user = await ctx.users
      .findOneAndUpdate(
        { id: input.id },
        { id: input.id, uuid, verifiedAt: Date.now() },
        { upsert: true, new: true }
      )
      .lean()
      .exec();

    return Result.ok(user);
  });
}

async function getUuidFromVerifyInput(
  ctx: AppContext,
  input: VerifyInput
): Promise<Result<string, VerifyCodeNotFoundError>> {
  if (input.method === VerifyBy.Force) {
    return Result.ok(input.uuid);
  }

  const verifyCode = await ctx.verifyCodes
    .findOneAndDelete({ code: input.code })
    .select({ uuid: true })
    .lean()
    .exec();

  return nullableToResult(verifyCode?.uuid, () => new VerifyCodeNotFoundError());
}

export async function unverifyUser(
  ctx: AppContext,
  input: UserInput
): Promise<Result<User, UserNotFoundError>> {
  const user = await ctx.users
    .findOneAndUpdate(
      userFilter(input),
      { $unset: { uuid: "" }, unverifiedAt: Date.now() },
      { new: true }
    )
    .lean()
    .exec();

  return nullableToResult(user, () => new UserNotFoundError());
}
