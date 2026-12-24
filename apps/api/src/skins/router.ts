/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerSearchBy } from "@statsify/contract";
import { authed, png } from "../orpc.ts";
import { getHead, getRender, getSkin } from "./service.ts";
import { getOrThrow } from "../result.ts";

export const skinsRouter = authed.skins.router({
  get: authed.skins.get.handler(async ({ input: { params }, context }) => {
    const skin = await getSkin(context, { kind: PlayerSearchBy.Id, id: params.id });
    return getOrThrow(skin);
  }),

  head: authed.skins.head.handler(async ({ input: { params }, context }) => {
    const head = await getHead(context, params.id);
    return png(getOrThrow(head));
  }),

  render: authed.skins.render.handler(async ({ input: { params }, context }) => {
    const render = await getRender(context, params.id, false);
    return png(getOrThrow(render));
  }),

  renderExtruded: authed.skins.renderExtruded.handler(async ({ input: { params }, context }) => {
    const render = await getRender(context, params.id, true);
    return png(getOrThrow(render));
  }),
});
