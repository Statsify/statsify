/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../typegoose.ts";
import { Commands } from "@statsify/schemas";
import { getModelForClass } from "@typegoose/typegoose";

const commandsModel = getModelForClass(Commands);

export async function incrementCommandRuns(command: string) {
  const commands = command.split(" ");

  const incrementedCommands = Object.fromEntries(
    commands.map((_, index) => [`usage.${commands.slice(0, index + 1).join("_")}`, 1])
  );

  incrementedCommands["usage.commands"] = 1;

  await commandsModel
    .updateOne({ name: "commands" }, { $inc: incrementedCommands }, { upsert: true })
    .lean()
    .exec();
}

export async function getCommandUsage() {
  const commands = await commandsModel.findOne({ name: "commands" }).lean().exec();

  if (!commands) return { commands: 0 };

  return commands.usage;
}
