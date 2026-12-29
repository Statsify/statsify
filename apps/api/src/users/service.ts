/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { User, UserTier } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { config } from "@statsify/config";
import { getLogoPath } from "@statsify/assets";
import { readFile, rm, writeFile } from "node:fs/promises";
import {
  UserSearchBy,
  type PremiumUpdate,
  type PremiumUser,
  type UserInput,
  VerifyBy,
  type VerifyInput,
  VerifyCodeNotFoundError,
  UserNotFoundError,
  BadgeNotFoundError,
} from "@statsify/contract";
import type { AppContext } from "../orpc.ts";
import { err, ok, Result, safeTry } from "neverthrow";
import { nullableToResult } from "../result.ts";

const mediaRoute = await config("api.mediaRoot");

function userFilter(input: UserInput) {
  switch (input.kind) {
    case UserSearchBy.DiscordId:
      return { id: input.id };
    case UserSearchBy.Uuid:
      return { uuid: input.id };
  }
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

export async function getPremiumUsers(ctx: AppContext): Promise<PremiumUser[]> {
  return ctx.users
    .find({ tier: { $gte: UserTier.IRON, $lte: UserTier.NETHERITE } })
    .select({ id: true, tier: true, serverBooster: true, patreon: true })
    .lean()
    .exec();
}

export async function updatePremium(
  ctx: AppContext,
  id: string,
  update: PremiumUpdate
): Promise<User> {
  const fields = Object.entries(update);
  const added = fields.filter(([, value]) => value);
  const removed = fields.filter(([, value]) => !value).map(([field]) => [field, ""]);

  return ctx.users
    .findOneAndUpdate(
      { id },
      { $set: Object.fromEntries(added), $unset: Object.fromEntries(removed) },
      { upsert: true, new: true }
    )
    .lean()
    .exec();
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
  return safeTry(async function* () {
    const user = yield* await getUser(ctx, input);
    const path = badgePath(user);

    if (!path) return err(new BadgeNotFoundError());

    const buffer = await readFile(path);
    return ok(buffer);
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

  if (!user) return err(new UserNotFoundError());

  await writeFile(badgePathForId(user.id), badge);

  return ok();
}

export async function deleteBadge(
  ctx: AppContext,
  input: UserInput
): Promise<Result<void, UserNotFoundError>> {
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { hasBadge: false })
    .lean()
    .exec();

  if (!user) return err(new UserNotFoundError());

  await rm(badgePathForId(user.id), { force: true });

  return ok();
}

export async function verifyUser(
  ctx: AppContext,
  input: VerifyInput
): Promise<Result<User, VerifyCodeNotFoundError>> {
  return safeTry(async function* () {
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

    return ok(user);
  });
}

async function getUuidFromVerifyInput(
  ctx: AppContext,
  input: VerifyInput
): Promise<Result<string, VerifyCodeNotFoundError>> {
  if (input.method === VerifyBy.Force) {
    return ok(input.uuid);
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
