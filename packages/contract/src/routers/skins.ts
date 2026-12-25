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
import { authed, AuthRole } from "../auth.ts";
import type { Skin } from "@statsify/schemas";
import { MojangUnavailableError, PlayerNotFoundError } from "../errors.ts";

const UuidParams = z.object({ id: UuidSchema });

export const skins = {
  head: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/head" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [MojangUnavailableError.code]: MojangUnavailableError,
    }),

  render: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/render" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [MojangUnavailableError.code]: MojangUnavailableError,
    }),

  renderExtruded: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}/render/extruded" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Blob>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [MojangUnavailableError.code]: MojangUnavailableError,
    }),

  get: authed({ weight: 1, role: AuthRole.MEMBER })
    .meta(openapi({ method: "GET", path: "/skins/{id}" }))
    .input(z.object({ params: UuidParams }))
    .output(type<Skin>())
    .errors({
      [PlayerNotFoundError.code]: PlayerNotFoundError,
      [MojangUnavailableError.code]: MojangUnavailableError,
    }),
};
