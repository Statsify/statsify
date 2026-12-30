/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { deleteTag, getTag, getTags, saveTag } from "./service.ts";
import { getOrThrow } from "../result.ts";

export const tagsRouter = authed.tags.router({
  list: authed.tags.list.handler(({ context }) => getTags(context)),

  get: authed.tags.get.handler(async ({ input: { params }, context }) => {
    const tag = await getTag(context, params.name);
    return getOrThrow(tag);
  }),

  save: authed.tags.save.handler(({ input: { params, body }, context }) =>
    saveTag(context, { name: params.name, ...body })
  ),

  delete: authed.tags.delete.handler(async ({ input: { params }, context }) => {
    const tag = await deleteTag(context, params.name);
    return getOrThrow(tag);
  }),
});
