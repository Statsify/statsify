/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput, UuidInput } from "../inputs.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetSkinTexturesResponse } from "@statsify/api-client";
import { authed, AuthRole } from "../auth.ts";

export const skins = {
  head: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/head" }))
    .input(z.object({ params: UuidInput }))
    .output(type<Blob>()),

  render: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}" }))
    .input(UuidInput)
    .output(type<Blob>()),

  extrudedRender: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skin/{id}/extruded" }))
    .input(UuidInput)
    .output(type<Blob>()),

  textures: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skin/{id}/textures" }))
    .input(PlayerInput)
    .output(type<GetSkinTexturesResponse>()),
};
