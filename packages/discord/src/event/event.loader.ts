/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { AbstractEventListener } from "./abstract-event.listener.js";
import { Container } from "typedi";
import { GatewayDispatchEvents } from "discord-api-types/v10";
import { Logger, setRequestAttributes, withRequestEvent } from "@statsify/logger";
import { WebsocketShard } from "tiny-discord";
import { readdir } from "node:fs/promises";
import { statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const logger = new Logger("EventLoader");

const SLOW_EVENT_MS = 5000;

export async function loadEvents(websocket: WebsocketShard, dir: string) {
  const files = await getEventFileUrls(dir);
  const events = await Promise.all(files.map(importEvent));
  const eventsMap = new Map<GatewayDispatchEvents, AbstractEventListener<any>>(
    events.flat().map((event) => [event.event, event])
  );

  websocket.on("event", (event) => {
    const listener = eventsMap.get(event.t as GatewayDispatchEvents);
    if (!listener) return;

    return withRequestEvent(
      () => {
        setRequestAttributes({ "discord.gateway.event": event.t });
        return Sentry.startSpan({ op: "gateway", name: event.t }, () => listener.onEvent(event.d));
      },
      () => ({ message: `gateway ${event.t}`, slowMs: SLOW_EVENT_MS })
    );
  });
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
