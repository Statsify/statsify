/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { AppContext } from "../orpc.ts";

const COMMANDS_DOCUMENT_NAME = "commands";

export async function incrementCommandRuns(ctx: AppContext, command: string) {
  const commands = command.split(" ");

  const incrementedCommands = Object.fromEntries(
    commands.map((_, index) => [`usage.${commands.slice(0, index + 1).join("_")}`, 1])
  );

  incrementedCommands["usage.commands"] = 1;

  await ctx.commands
    .updateOne({ name: COMMANDS_DOCUMENT_NAME }, { $inc: incrementedCommands }, { upsert: true })
    .exec();
}

export async function getCommandUsage(ctx: AppContext) {
  const commands = await ctx.commands.findOne({ name: COMMANDS_DOCUMENT_NAME }).lean().exec();

  if (!commands) return { commands: 0 };

  return commands.usage;
}
