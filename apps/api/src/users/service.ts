/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";
import { User } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import { config } from "@statsify/config";
import { getLogoPath } from "@statsify/assets";
import { readFile, rm, writeFile } from "node:fs/promises";
import { UserSearchBy, type UserInput } from "@statsify/contract";
import type { AppContext } from "../orpc.ts";

const mediaRoute = await config("api.mediaRoot");

function userFilter(input: UserInput) {
  switch (input.kind) {
    case UserSearchBy.DiscordId:
      return { id: input.id };
    case UserSearchBy.Uuid:
      return { uuid: input.id };
  }
}

export function getUser(ctx: AppContext, input: UserInput): Promise<User | null> {
  return ctx.users.findOne(userFilter(input)).lean().exec();
}

export function updateUser(
  ctx: AppContext,
  input: UserInput,
  update: Partial<User>
): Promise<User | null> {
  return ctx.users
    .findOneAndUpdate(userFilter(input), { $set: flatten(update) })
    .lean()
    .exec();
}

const badgePath = (id: string) => `${mediaRoute}/badges/${id}.png`;

export async function getBadge(ctx: AppContext, input: UserInput): Promise<Buffer> {
  const user = await getUser(ctx, input);

  if (!user) throw new ORPCError("NOT_FOUND", { message: "user" });

  let path: string | undefined = undefined;

  if (user.hasBadge && User.isGold(user)) {
    path = badgePath(user.id);
  } else if (user.tier) {
    path = getLogoPath(user);
  } else if (user.uuid) {
    path = getLogoPath("verified", 28);
  }

  if (!path) throw new ORPCError("NOT_FOUND", { message: "badge" });

  return readFile(path);
}

export async function updateBadge(ctx: AppContext, input: UserInput, badge: Buffer): Promise<void> {
  // TODO: check permissions if user can set a badge
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { hasBadge: true }, { projection: { id: true } })
    .lean()
    .exec();

  if (!user) return null;

  await writeFile(badgePath(user.id), badge);
}

export async function deleteBadge(ctx: AppContext, input: UserInput): Promise<void> {
  const user = await ctx.users
    .findOneAndUpdate(userFilter(input), { hasBadge: false })
    .lean()
    .exec();

  if (!user) throw new ORPCError("NOT_FOUND", { message: "user" });

  await rm(badgePath(user.id), { force: true });
}

async function getUuidFromCode(ctx: AppContext, code: string): Promise<string> {
  const verifyCode = await ctx.verifyCodes.findOneAndDelete({ code }).lean().exec();

  if (!verifyCode) throw new ORPCError("NOT_FOUND", { message: "verifyCode" });

  return verifyCode.uuid;
}

export async function verifyUser(
  ctx: AppContext,
  uuidOrCode: string,
  id: string
): Promise<User | null> {
  const uuid =
    uuidOrCode.length >= 32
      ? uuidOrCode.replaceAll("-", "")
      : await getUuidFromCode(ctx, uuidOrCode);

  // Unverify anyone previously linked to this UUID
  await ctx.users
    .updateMany({ uuid }, { $unset: { uuid: "" } })
    .lean()
    .exec();

  // Link the discord id to the UUID
  const user = await ctx.users
    .findOneAndUpdate({ id }, { id, uuid, verifiedAt: Date.now() }, { upsert: true, new: true })
    .lean()
    .exec();

  return user;
}

export async function unverifyUser(ctx: AppContext, input: UserInput): Promise<User | null> {
  const user = await ctx.users
    .findOneAndUpdate(
      userFilter(input),
      { $unset: { uuid: "" }, unverifiedAt: Date.now() },
      { new: true }
    )
    .lean()
    .exec();

  return user;
}
