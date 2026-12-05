/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { os, png } from "../orpc.js";

export const skinRouter = os.skin.router({
  head: os.skin.head.handler(async ({ input: { uuid, size }, context }) =>
    png(await context.skinService.getHead(uuid, size))
  ),

  render: os.skin.render.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, false))
  ),

  extrudedRender: os.skin.extrudedRender.handler(async ({ input: { uuid }, context }) =>
    png(await context.skinService.getRender(uuid, true))
  ),

  textures: os.skin.textures.handler(async ({ input: { player }, context }) => {
    const skin = await context.skinService.getSkin(player);
    return { success: !!skin, skin };
  }),
});
