/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AbstractEventListener } from "./abstract-event.listener.js";
import { Container } from "typedi";
import { readdir } from "node:fs/promises";
import { statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { rootLogger } from "../logger.js";
import type { Client, ToEventProps } from "@discordjs/core";

const logger = rootLogger.child({ context: "EventLoader" });

export async function loadEvents(client: Client, dir: string) {
  const files = await getEventFileUrls(dir);
  const events = await Promise.all(files.map(importEvent));

  for (const listener of events.flat()) {
    client.on(listener.event, ({ data }: ToEventProps<any>) => listener.onEvent(data));
  }
}

async function importEvent(file: string): Promise<AbstractEventListener<any>[]> {
  const event = await import(file);

  return Object.keys(event)
    .filter((key) => key !== "default")
    .map((key) => {
      try {
        const constructor = event[key];
        const instance = Container.get<AbstractEventListener<any>>(constructor);
        return instance;
      } catch (err) {
        logger.error(`Failed to load event in ${file} with import ${key}`);
        logger.error(err);
        return null;
      }
    })
    .filter(Boolean) as AbstractEventListener<any>[];
}

async function getEventFileUrls(dir: string): Promise<string[]> {
  const toLoad: string[] = [];

  const files = await readdir(dir);

  await Promise.all(
    files.map(async (file) => {
      const path = join(dir, file);

      if (statSync(path).isDirectory()) {
        toLoad.push(...(await getEventFileUrls(path)));
      } else if (file.endsWith(".event.js")) {
        toLoad.push(pathToFileURL(path).href);
      }
    })
  );

  return toLoad;
}
