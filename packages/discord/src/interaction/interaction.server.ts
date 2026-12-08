/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type APIInteraction,
  InteractionResponseType,
  InteractionType,
} from "discord-api-types/v10";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { Logger } from "@statsify/logger";
import { buffer } from "node:stream/consumers";
import { finished } from "node:stream/promises";
import { verifyKey } from "discord-interactions";
import type { InteractionReply, InteractionResponder } from "./interaction.js";
import type { RawFile } from "@discordjs/rest";

type InteractionRequestHandler = (
  interaction: APIInteraction,
  respond: InteractionResponder
) => Promise<void>;

export class InteractionServer {
  readonly #publicKey: string;
  readonly #server = createServer((request, response) => this.#onRequest(request, response));
  #handler?: InteractionRequestHandler;
  readonly #logger = new Logger("InteractionServer");

  constructor(publicKey: string) {
    this.#publicKey = publicKey;
    this.#server.on("error", (error) => this.#logger.error(error));
  }

  onInteraction(handler: InteractionRequestHandler) {
    this.#handler = handler;
  }

  listen(port: number) {
    return new Promise<void>((resolve, reject) => {
      this.#server.once("error", reject);
      this.#server.listen(port, resolve);
    });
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
      await this.#handler?.(interaction, (reply) => respond(response, reply));
    } finally {
      if (!response.writableEnded) response.writeHead(500).end();
    }
  }
}

async function respond(response: ServerResponse, { files, ...reply }: InteractionReply) {
  const json = JSON.stringify(reply);

  const [contentType, payload] = files?.length
    ? await toMultipart(json, files)
    : ["application/json", json];

  response.writeHead(200, { "Content-Type": contentType });

  response.end(payload);
  // end's callback never runs when Discord already closed the request
  await finished(response);
}

async function toMultipart(
  json: string,
  files: RawFile[]
): Promise<[contentType: string, payload: Buffer]> {
  const form = new FormData();
  form.append("payload_json", json);

  for (const [index, file] of files.entries()) {
    const data = typeof file.data === "object" ? new Uint8Array(file.data) : `${file.data}`;
    form.append(`files[${index}]`, new Blob([data], { type: file.contentType }), file.name);
  }

  const multipart = new Response(form);
  return [multipart.headers.get("content-type")!, Buffer.from(await multipart.arrayBuffer())];
}
