/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed, png } from "../orpc.ts";
import { getHead, getRender, getSkin } from "./skin.service.ts";

export const skinRouter = authed.skin.router({
  head: authed.skin.head.handler(async ({ input: { uuid, size } }) =>
    png(await getHead(uuid, size))
  ),

  render: authed.skin.render.handler(async ({ input: { uuid } }) => png(await getRender(uuid))),

  extrudedRender: authed.skin.extrudedRender.handler(async ({ input: { uuid } }) =>
    png(await getRender(uuid, { extruded: true }))
  ),

  textures: authed.skin.textures.handler(async ({ input: { player } }) => {
    const skin = await getSkin(player);
    return { success: !!skin, skin };
  }),
});
