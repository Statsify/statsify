/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { UuidSchema } from "../inputs.ts";
import { type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetSkinTexturesResponse } from "@statsify/api-client";
import { authed, AuthRole } from "../auth.ts";
import { PlayerNotFoundError } from "./players.ts";

const UuidParams = z.object({ id: UuidSchema });

export const skins = {
  head: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/head" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  render: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  extrudedRender: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/extruded" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),

  textures: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/textures" }))
    .input(z.object({ params: UuidParams }))
    .output(type<GetSkinTexturesResponse>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
    }),
};
