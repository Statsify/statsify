/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed, png } from "../orpc.ts";
import { getHead } from "./service.ts";

export const skinsRouter = authed.skins.router({
  head: authed.skins.head.handler(async ({ input: { params }, errors }) => {
    const head = await getHead(params.id);
    if (!head) throw errors.PlayerNotFound();
    return png(head);
  }),

  render: authed.skins.render.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, false))
  ),

  extrudedRender: authed.skins.extrudedRender.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, true))
  ),

  textures: authed.skins.textures.handler(async ({ input: { player }, context }) => {
    const skin = await context.skinService.getSkin(player);
    return { success: !!skin, skin };
  }),
});
