/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type Context, authed, png } from "../orpc.ts";
import type { SkinRender } from "./skin.service.ts";

const skinPng = ({ image, cacheable }: SkinRender, { response }: Context) => {
  if (!cacheable) response.setHeader("Cache-Control", "no-store");
  return png(image);
};

export const skinRouter = authed.skin.router({
  head: authed.skin.head.handler(async ({ input: { uuid, size }, context }) =>
    skinPng(await context.skinService.getHead(uuid, size), context)
  ),

  render: authed.skin.render.handler(async ({ input: { uuid }, context }) =>
    skinPng(await context.skinService.getRender(uuid, false), context)
  ),

  extrudedRender: authed.skin.extrudedRender.handler(async ({ input: { uuid }, context }) =>
    skinPng(await context.skinService.getRender(uuid, true), context)
  ),

  textures: authed.skin.textures.handler(async ({ input: { player }, context }) => {
    const skin = await context.skinService.getSkin(player);
    return { success: !!skin, skin };
  }),
});
