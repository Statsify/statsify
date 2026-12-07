/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed, png } from "../orpc.ts";

export const skinRouter = authed.skin.router({
  head: authed.skin.head.handler(async ({ input: { uuid, size }, context }) =>
    png(await context.skinService.getHead(uuid, size))
  ),

  storedHead: authed.skin.storedHead.handler(async ({ input: { uuid, size }, context }) =>
    png(await context.skinService.getStoredHead(uuid, size))
  ),

  storedRender: authed.skin.storedRender.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getStoredRender(uuid))
  ),

  texture: authed.skin.texture.handler(async ({ input: { uuid }, context }) => {
    const { texture, slim } = await context.skinService.getStoredTexture(uuid);
    // The texture doesn't carry its arm width.
    return { headers: { "x-skin-model": slim ? "slim" : "classic" }, body: png(texture) };
  }),

  render: authed.skin.render.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, false))
  ),

  extrudedRender: authed.skin.extrudedRender.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, true))
  ),

  textures: authed.skin.textures.handler(async ({ input: { player }, context }) => {
    const skin = await context.skinService.getSkin(player);
    return { success: !!skin, skin };
  }),
});
