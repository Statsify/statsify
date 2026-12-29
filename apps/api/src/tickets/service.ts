/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type TicketInput, TicketNotFoundError } from "@statsify/contract";
import { nullableToResult } from "../result.ts";
import type { AppContext } from "../orpc.ts";
import type { Result } from "neverthrow";
import type { Ticket } from "@statsify/schemas";

export async function getTickets(ctx: AppContext): Promise<Ticket[]> {
  return ctx.tickets.find().lean().exec();
}

export async function getTicket(
  ctx: AppContext,
  { by, id }: TicketInput
): Promise<Result<Ticket, TicketNotFoundError>> {
  const ticket = await ctx.tickets
    .findOne({ [by]: id })
    .lean()
    .exec();

  return nullableToResult(ticket, () => new TicketNotFoundError());
}

export async function saveTicket(ctx: AppContext, ticket: Ticket) {
  await ctx.tickets.replaceOne({ owner: ticket.owner }, ticket, { upsert: true }).exec();
}

export async function deleteTicket(
  ctx: AppContext,
  { by, id }: TicketInput
): Promise<Result<Ticket, TicketNotFoundError>> {
  const ticket = await ctx.tickets
    .findOneAndDelete({ [by]: id })
    .lean()
    .exec();

  return nullableToResult(ticket, () => new TicketNotFoundError());
}
