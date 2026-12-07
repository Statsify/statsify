/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";
import { authed, png } from "../orpc.ts";
import type { User } from "@statsify/schemas";

export const userRouter = authed.user.router({
  get: authed.user.get.handler(async ({ input: { tag }, context }) => {
    const user = await context.userService.get(tag);

    return {
      success: !!user,
      user,
    };
  }),

  update: authed.user.update.handler(async ({ input: { query, body }, context }) => {
    const user = await context.userService.update(query.tag, body as Partial<User>);

    return {
      success: !!user,
      user,
    };
  }),

  badge: authed.user.badge.handler(async ({ input: { tag }, context }) =>
    png(await context.userService.getBadge(tag))
  ),

  setBadge: authed.user.setBadge.handler(async ({ input: { query, body }, context }) => {
    await context.userService.updateBadge(query.tag, Buffer.from(await body.arrayBuffer()));
    return { success: true };
  }),

  deleteBadge: authed.user.deleteBadge.handler(async ({ input: { query }, context }) => {
    await context.userService.deleteBadge(query.tag);
    return { success: true };
  }),

  verify: authed.user.verify.handler(async ({ input: { query }, context }) => {
    const { code, uuid, id } = query;
    let input: string;

    if (uuid) {
      input = uuid;
    } else if (code) {
      input = code;
    } else {
      throw new ORPCError("BAD_REQUEST", { message: "No code or uuid provided" });
    }

    const user = await context.userService.verifyUser(input, id);

    return {
      success: !!user,
      user,
    };
  }),

  unverify: authed.user.unverify.handler(async ({ input: { query }, context }) => {
    const user = await context.userService.unverifyUser(query.tag);

    return {
      success: !!user,
      user,
    };
  }),
});
