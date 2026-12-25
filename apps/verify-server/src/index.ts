/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import minecraftProtocol, { createServer, states } from "minecraft-protocol";
import {
  createLogger,
  setRequestAttributes,
  tagRequestAttributes,
  withRequestEvent,
} from "@statsify/logger";
import { UserLogo, VerifyCode } from "@statsify/schemas";
import { formatTime } from "@statsify/util";
import { config } from "@statsify/config";
import { connect } from "mongoose";
import { generateCode } from "./generate-code.ts";
import { getLogoPath } from "@statsify/assets";
import { getModelForClass } from "@typegoose/typegoose";
import { once } from "node:events";
import { readFileSync } from "node:fs";

declare module "@statsify/logger" {
  interface RequestAttributes {
    "statsify.player"?: string;
    "statsify.verify.code"?: "existing" | "created";
  }
}

tagRequestAttributes(["statsify.player"]);

const logger = createLogger("verify-server");

const codeCreatedMessage = (code: string, time: Date) => {
  // Add on the expirey time to the time provided by mongo
  let expireTime = time.getTime() + 300 * 1000;
  expireTime -= Date.now();

  return `§9§lStatsify Verification Server\n\n§r§7Your verification code is §c§l${code}§r§7\n\nHead back over to §5Discord §r§7and run §f§l/verify§r§7\nYour code will expire in §8${formatTime(
    expireTime,
    { short: false }
  )}§r§7.`;
};

await connect(await config("database.mongoUri"));

const verifyCodesModel = getModelForClass(VerifyCode);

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

logger.info("Server Started");

server.on("login", async (client) => {
  await withRequestEvent(
    () =>
      Sentry.startSpan({ op: "login", name: "login" }, async () => {
        const uuid = client.uuid.replaceAll("-", "");
        setRequestAttributes({ "statsify.player": uuid });

        const previousVerifyCode = await verifyCodesModel.findOne({ uuid }).lean().exec();

        if (previousVerifyCode) {
          setRequestAttributes({ "statsify.verify.code": "existing" });
          return client.end(
            codeCreatedMessage(previousVerifyCode.code, previousVerifyCode.expireAt)
          );
        }

        const code = await generateCode(verifyCodesModel);
        const verifyCode = await verifyCodesModel.create(new VerifyCode(uuid, code));

        setRequestAttributes({ "statsify.verify.code": "created" });
        client.end(codeCreatedMessage(verifyCode.code, verifyCode.expireAt));
      }),
    () => "login"
  );
});
