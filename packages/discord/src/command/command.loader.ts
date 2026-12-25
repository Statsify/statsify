/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container } from "typedi";
import { readdir } from "node:fs/promises";
import { statSync } from "node:fs";
import { join } from "node:path";
import type { CommandResolvable } from "./command.resolvable.js";
import type { Constructor } from "@statsify/util";
import { scanCommands, scanContextMenu } from "./command.builder.js";
import { pathToFileURL } from "node:url";
import { rootLogger } from "../logger.js";

const logger = rootLogger.child({ context: "CommandLoader" });

export async function loadCommands(dir: string) {
  const files = await getCommandFileUrls(dir);
  const commands = await Promise.all(files.map(importCommand));

  return new Map<string, CommandResolvable>(
    commands
      .flat()
      .filter((command) => command !== undefined)
      .map((command) => [command.name, command] as const)
  );
}

export function isCommandClass(value: unknown): value is Constructor<object> {
  // try to filter out function exports since classes will not have a writeable prototype.
  return (
    typeof value === "function" && !Object.getOwnPropertyDescriptor(value, "prototype")?.writable
  );
}

async function importCommand(file: string) {
  const command = await import(file);
  const commands: (CommandResolvable | undefined)[] = [];

  const keys = Object.keys(command)
    .filter((key) => key !== "default")
    .filter((key) => isCommandClass(command[key]));

  for (const key of keys) {
    try {
      const constructor = command[key];
      const instance = Container.get<object>(constructor);

      commands.push(scanCommands(instance, constructor), scanContextMenu(instance, constructor));
    } catch (err) {
      logger.error(`Failed to load command in ${file} with import ${key}`);
      logger.error(err);
    }
  }

  return commands;
}

async function getCommandFileUrls(dir: string): Promise<string[]> {
  const toLoad: string[] = [];

  const files = await readdir(dir);

  await Promise.all(
    files.map(async (file) => {
      const path = join(dir, file);

      if (statSync(path).isDirectory()) {
        toLoad.push(...(await getCommandFileUrls(path)));
      } else if (file.endsWith(".command.js")) {
        toLoad.push(pathToFileURL(path).href);
      }
    })
  );

  return toLoad;
}
