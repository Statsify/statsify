/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import minecraftProtocol, { createServer, states } from "minecraft-protocol";
import { Logger } from "@statsify/logger";
import { UserLogo } from "@statsify/schemas";
import { client as apiClient } from "@statsify/api-client";
import { formatTime } from "@statsify/util";
import { config } from "@statsify/config";
import { getLogoPath } from "@statsify/assets";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { ActiveVerifyCode } from "@statsify/contract";

const logger = new Logger("verify-server");

const codeCreatedMessage = ({ code, expiresAt }: ActiveVerifyCode) =>
  `§9§lStatsify Verification Server\n\n§r§7Your verification code is §c§l${code}§r§7\n\nHead back over to §5Discord §r§7and run §f§l/verify§r§7\nYour code will expire in §8${formatTime(
    expiresAt - Date.now(),
    { short: false }
  )}§r§7.`;

const serverLogo = readFileSync(getLogoPath(UserLogo.DEFAULT, 64), {
  encoding: "base64",
});

const server = createServer({
  host: await config("verifyServer.hostIp"),
  maxPlayers: 2,
  motd: "§9§lStatsify Verification",
  version: false,
  fallbackVersion: minecraftProtocol.supportedVersions.at(-1),
  errorHandler: (_, error) => {
    logger.error(error);
  },
  beforePing: (response, client) => {
    // Remove the version from the response, and show the server as compatible with every version
    response.version.name = "";
    response.version.protocol = client.protocolVersion;

    // Set the server icon
    response.favicon = `data:image/png;base64,${serverLogo}`;
  },
  beforeLogin: (client) => {
    // Only perform writes when the name is compress
    const { write, end } = client;

    client.write = (name, params) => {
      if (name === "compress") write.call(client, name, params);
    };

    client.end = (reason) => {
      client.write = write;
      // minecraft-protocol moves clients before 1.20.2 to play right after login success
      client.state = states.LOGIN;
      end.call(client, reason);
    };
  },
});

await once(server, "listening");

process.on("uncaughtException", (error) => logger.error(error));
process.on("unhandledRejection", (reason) => logger.error(reason));

logger.log("Server Started");

server.on("login", async (client) => {
  try {
    logger.verbose(`${client.username} [${client.uuid}] has joined`);

    const [error, verifyCode] = await apiClient.verifyCodes.create({ body: { uuid: client.uuid } });

    if (error) throw error;

    client.end(codeCreatedMessage(verifyCode));
  } catch (error) {
    logger.error(error);
  }
});
