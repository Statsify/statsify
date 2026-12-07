/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput, UuidInput } from "./inputs.ts";
import { SITE_ONLY } from "./auth.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetSkinTexturesResponse } from "@statsify/api-client";

const HeadInput = UuidInput.extend({
  size: z.coerce.number().int().min(8).max(800).default(160).describe("The size of the head"),
});

export const skin = {
  head: oc
    .meta(openapi({ method: "GET", path: "/skin/head" }))
    .input(HeadInput)
    .output(type<Blob>()),

  storedHead: oc
    .meta(openapi({ method: "GET", path: "/skin/head/stored" }))
    .meta(SITE_ONLY)
    .input(HeadInput)
    .output(type<Blob>()),

  storedRender: oc
    .meta(openapi({ method: "GET", path: "/skin/stored" }))
    .meta(SITE_ONLY)
    .input(UuidInput)
    .output(type<Blob>()),

  texture: oc
    .meta(openapi({ method: "GET", path: "/skin/texture", outputStructure: "detailed" }))
    .meta(SITE_ONLY)
    .input(UuidInput)
    .output(type<{ headers: { "x-skin-model": "slim" | "classic" }; body: Blob }>()),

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
