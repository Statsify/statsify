/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authMeta } from "./auth.ts";
import {
  AutocompleteType,
  MAX_AUTOCOMPLETE_NAME_LENGTH,
  MAX_GUILD_NAME_LENGTH,
} from "@statsify/api-client";
import { UserIdInput } from "./user.ts";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetAutocompleteResponse, SuccessResponse } from "@statsify/api-client";

const admin = oc.meta(authMeta({ role: AuthRole.ADMIN, weight: 0 }));

const AutocompleteTypeInput = z.enum(AutocompleteType).meta({ id: "AutocompleteType" });

export const autocomplete = {
  get: admin
    .meta(openapi({ method: "GET", path: "/autocomplete" }))
    .input(
      UserIdInput.extend({
        type: AutocompleteTypeInput,
        query: z.string().max(MAX_GUILD_NAME_LENGTH),
      }).refine(({ type, query }) => query.length <= MAX_AUTOCOMPLETE_NAME_LENGTH[type], {
        path: ["query"],
      })
    )
    .output(type<GetAutocompleteResponse>()),

  addHistory: admin
    .meta(openapi({ method: "POST", path: "/autocomplete/history", successStatus: 201 }))
    .input(
      UserIdInput.extend({
        type: AutocompleteTypeInput,
        name: z
          .string()
          .max(MAX_GUILD_NAME_LENGTH)
          .describe("A player's username or a guild's name"),
      }).refine(({ type, name }) => name.length <= MAX_AUTOCOMPLETE_NAME_LENGTH[type], {
        path: ["name"],
      })
    )
    .output(type<SuccessResponse>()),

  clearHistory: admin
    .meta(openapi({ method: "DELETE", path: "/autocomplete/history", inputStructure: "detailed" }))
    .input(z.object({ query: UserIdInput }))
    .output(type<SuccessResponse>()),
};
