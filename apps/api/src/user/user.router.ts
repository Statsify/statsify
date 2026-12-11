/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ORPCError } from "@orpc/server";
import { authed, png } from "../orpc.ts";
import {
  deleteBadge,
  getBadge,
  getUser,
  unverifyUser,
  updateBadge,
  updateUser,
  verifyUser,
} from "./user.service.ts";
import type { User } from "@statsify/schemas";

export const userRouter = authed.user.router({
  get: authed.user.get.handler(async ({ input: { tag } }) => {
    const user = await getUser(tag);

    return {
      success: !!user,
      user,
    };
  }),

  update: authed.user.update.handler(async ({ input: { query, body } }) => {
    const user = await updateUser(query.tag, body as Partial<User>);

    return {
      success: !!user,
      user,
    };
  }),

  badge: authed.user.badge.handler(async ({ input: { tag } }) => png(await getBadge(tag))),

  setBadge: authed.user.setBadge.handler(async ({ input: { query, body } }) => {
    await updateBadge(query.tag, Buffer.from(await body.arrayBuffer()));
    return { success: true };
  }),

  deleteBadge: authed.user.deleteBadge.handler(async ({ input: { query } }) => {
    await deleteBadge(query.tag);
    return { success: true };
  }),

  verify: authed.user.verify.handler(async ({ input: { query } }) => {
    const { code, uuid, id } = query;
    let input: string;

    if (uuid) {
      input = uuid;
    } else if (code) {
      input = code;
    } else {
      throw new ORPCError("BAD_REQUEST", { message: "No code or uuid provided" });
    }

    const user = await verifyUser(input, id);

    return {
      success: !!user,
      user,
    };
  }),

  unverify: authed.user.unverify.handler(async ({ input: { query } }) => {
    const user = await unverifyUser(query.tag);

    return {
      success: !!user,
      user,
    };
  }),
});
