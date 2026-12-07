/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput, UuidInput } from "./inputs.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetSkinTexturesResponse } from "@statsify/api-client";

export const skin = {
  head: oc
    .meta(openapi({ method: "GET", path: "/skin/head" }))
    .input(
      UuidInput.extend({
        size: z.coerce.number().int().min(8).max(800).default(160).describe("The size of the head"),
      })
    )
    .output(type<Blob>()),

  render: oc
    .meta(openapi({ method: "GET", path: "/skin" }))
    .input(UuidInput)
    .output(type<Blob>()),

  extrudedRender: oc
    .meta(openapi({ method: "GET", path: "/skin/extruded" }))
    .input(UuidInput)
    .output(type<Blob>()),

  textures: oc
    .meta(openapi({ method: "GET", path: "/skin/textures" }))
    .input(PlayerInput)
    .output(type<GetSkinTexturesResponse>()),
};
