/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { deleteTicket, getTicket, getTickets, saveTicket } from "./service.ts";
import { getOrThrow } from "../result.ts";

export const ticketsRouter = authed.tickets.router({
  list: authed.tickets.list.handler(({ context }) => getTickets(context)),

  get: authed.tickets.get.handler(async ({ input: { params }, context }) => {
    const ticket = await getTicket(context, params);
    return getOrThrow(ticket);
  }),

  save: authed.tickets.save.handler(({ input: { params, body }, context }) =>
    saveTicket(context, { owner: params.owner, ...body })
  ),

  delete: authed.tickets.delete.handler(async ({ input: { params }, context }) => {
    const ticket = await deleteTicket(context, params);
    return getOrThrow(ticket);
  }),
});
