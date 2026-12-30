/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIInteraction,
  type APIInteractionResponse,
  InteractionResponseType,
  InteractionType,
} from "discord-api-types/v10";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { buffer } from "node:stream/consumers";
import { finished } from "node:stream/promises";
import { once } from "node:events";
import { rootLogger } from "../logger.js";
import { verifyKey } from "discord-interactions";
import type { InteractionResponder } from "./interaction.js";

const logger = rootLogger.child({ context: "InteractionServer" });

type InteractionHandler = (
  interaction: APIInteraction,
  respond: InteractionResponder
) => Promise<void>;

export class InteractionServer {
  readonly #publicKey: string;
  readonly #handler: InteractionHandler;
  readonly #server = createServer((request, response) => this.#onRequest(request, response));

  constructor(publicKey: string, handler: InteractionHandler) {
    this.#publicKey = publicKey;
    this.#handler = handler;
    this.#server.on("error", (error) => logger.error(error));
  }

  async listen(port: number) {
    await once(this.#server.listen(port), "listening");
    logger.info(`Listening for interactions on port ${port}`);
  }

  async #onRequest(request: IncomingMessage, response: ServerResponse) {
    const signature = request.headers["x-signature-ed25519"];
    const timestamp = request.headers["x-signature-timestamp"];
    const body = await buffer(request).catch(() => null);

    if (!body) {
      response.destroy();
      return;
    }

    if (
      typeof signature !== "string" ||
      typeof timestamp !== "string" ||
      !(await verifyKey(body, signature, timestamp, this.#publicKey))
    ) {
      response.writeHead(401).end();
      return;
    }

    const interaction = JSON.parse(body.toString()) as APIInteraction;

    if (interaction.type === InteractionType.Ping) {
      await respond(response, { type: InteractionResponseType.Pong });
      return;
    }

    try {
      await this.#handler(interaction, (reply) => respond(response, reply));
    } finally {
      if (!response.writableEnded) response.writeHead(500).end();
    }
  }
}

async function respond(response: ServerResponse, reply: APIInteractionResponse) {
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify(reply));
  await finished(response);
}
