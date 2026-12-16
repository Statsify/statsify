/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed, png } from "../orpc.ts";

export const skinRouter = authed.skin.router({
  head: authed.skin.head.handler(async ({ input: { uuid, size }, context }) =>
    png(await context.skinService.getHead(uuid, size))
  ),

  render: authed.skin.render.handler(async ({ input: { uuid, ...options }, context }) =>
    png(await context.skinService.getRender(uuid, false, options))
  ),

  extrudedRender: authed.skin.extrudedRender.handler(
    async ({ input: { uuid, ...options }, context }) =>
      png(await context.skinService.getRender(uuid, true, options))
  ),

  kart: authed.skin.kart.handler(async ({ input, context }) =>
    png(await context.skinService.getKartRender(input))
  ),

  warlords: authed.skin.warlords.handler(async ({ input, context }) =>
    png(await context.skinService.getWarlordsRender(input))
  ),

  warlordsWeapon: authed.skin.warlordsWeapon.handler(async ({ input, context }) =>
    png(await context.skinService.getWarlordsWeaponRender(input))
  ),

  warlordsMount: authed.skin.warlordsMount.handler(async ({ input, context }) =>
    png(await context.skinService.getWarlordsMountRender(input))
  ),

  smash: authed.skin.smash.handler(async ({ input, context }) =>
    png(await context.skinService.getSmashRender(input))
  ),

  textures: authed.skin.textures.handler(async ({ input: { player }, context }) => {
    const skin = await context.skinService.getSkin(player);
    return { success: !!skin, skin };
  }),
});
