/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";
import { authed, png } from "../orpc.ts";
import type { User } from "@statsify/schemas";
import {
  deleteBadge,
  getBadge,
  getUser,
  unverifyUser,
  updateBadge,
  updateUser,
  verifyUser,
} from "./service.ts";

export const usersRouter = authed.users.router({
  get: authed.users.get.handler(async ({ input: { params }, context, errors }) => {
    const user = await getUser(context, params.slug);
    if (!user) throw errors.UserNotFound();
    return user;
  }),

  update: authed.users.update.handler(async ({ input: { params, body }, context, errors }) => {
    const user = await updateUser(context, params.slug, body as Partial<User>);
    if (!user) throw errors.UserNotFound();
    return user;
  }),

  badge: authed.users.badge.handler(async ({ input: { params }, context }) => {
    const badge = await getBadge(context, params.slug);
    return png(badge);
  }),

  updateBadge: authed.users.updateBadge.handler(async ({ input: { params, body }, context }) => {
    const badge = Buffer.from(await body.arrayBuffer());
    await updateBadge(context, params.slug, badge);
  }),

  deleteBadge: authed.users.deleteBadge.handler(async ({ input: { params }, context }) => {
    await deleteBadge(context, params.slug);
  }),

  verify: authed.users.verify.handler(async ({ input: { query }, context }) => {
    const { code, uuid, id } = query;
    let input: string;

    if (uuid) {
      input = uuid;
    } else if (code) {
      input = code;
    } else {
      throw new ORPCError("BAD_REQUEST", { message: "No code or uuid provided" });
    }

    const user = await verifyUser(context, input, id);

    return {
      success: !!user,
      user,
    };
  }),

  unverify: authed.users.unverify.handler(async ({ input: { params }, context }) => {
    const user = await unverifyUser(context, params.slug);

    return {
      success: !!user,
      user,
    };
  }),
});
