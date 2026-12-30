/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole, authed } from "../auth.ts";
import { DiscordIdSchema, HypixelUsernameSchema, TicketInputSchema } from "../inputs.ts";
import { TicketNotFoundError } from "../errors.ts";
import { openapi } from "@orpc/openapi";
import { type } from "@orpc/contract";
import { z } from "zod";
import type { Ticket } from "@statsify/schemas";

const admin = authed({ weight: 1, role: AuthRole.ADMIN });

export const tickets = {
  list: admin.meta(openapi({ method: "GET", path: "/tickets" })).output(type<Ticket[]>()),

  get: admin
    .meta(openapi({ method: "GET", path: "/tickets/{by}/{id}" }))
    .input(z.object({ params: TicketInputSchema }))
    .output(type<Ticket>())
    .errors({ [TicketNotFoundError.code]: TicketNotFoundError }),

  save: admin.meta(openapi({ method: "PUT", path: "/tickets/{owner}", successStatus: 204 })).input(
    z.object({
      params: z.object({ owner: DiscordIdSchema }),
      body: z.object({ channel: DiscordIdSchema, username: HypixelUsernameSchema }),
    })
  ),

  delete: admin
    .meta(openapi({ method: "DELETE", path: "/tickets/{by}/{id}" }))
    .input(z.object({ params: TicketInputSchema }))
    .output(type<Ticket>())
    .errors({ [TicketNotFoundError.code]: TicketNotFoundError }),
};
