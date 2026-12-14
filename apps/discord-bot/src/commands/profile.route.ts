/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type AbstractCommandListener,
  type CommandContext,
  type ComponentRoute,
  createCustomId,
} from "@statsify/discord";

export const PROFILE_ROUTE = "p";

export function profileRoute(listener: AbstractCommandListener): ComponentRoute {
  return (interaction, { ownerId, values: [command, uuid] }) =>
    listener.rerunCommand(interaction, ownerId, command.split("."), { player: uuid });
}

export function getProfileCustomId(
  context: CommandContext,
  uuid: string,
  path = [context.getCommandName()]
) {
  return (page: string) =>
    createCustomId(PROFILE_ROUTE, context.getInteraction().getUserId(), path.join("."), uuid, page);
}
