/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Command, CommandContext, ErrorMessage, IMessage } from "@statsify/discord";
import {
  SERVER_REQUEST_TIMEOUT,
  type Server,
  type ServerMappingsServer,
  getServerBackground,
  getServerMappings,
} from "./server.util.js";
import { ServerArgument } from "./server.argument.js";
import { ServerProfile } from "./server.profile.js";
import { getTheme } from "#themes";
import { loadImage } from "skia-canvas";
import { render } from "@statsify/rendering";

const SERVER_STATUS_API_URL = "https://api.mcsrvstat.us/3/";

@Command({
  description: (t) => t("commands.server"),
  args: [ServerArgument],
})
export class ServerCommand {
  #mappings: ServerMappingsServer[];

  constructor() {
    getServerMappings().then((mappings) => {
      this.#mappings = mappings;
      return undefined;
    });
  }

  async run(context: CommandContext): Promise<IMessage> {
    const t = context.t();
    const user = context.getUser();

    const tag = context.option<string>("server");
    const server = await this.#getServer(tag);

    const [serverLogo, background] = await Promise.all([
      server.icon?.startsWith("data:image/png;base64,") ?
        loadImage(server.icon) :
        undefined,
      getServerBackground(server.mapping),
    ]);

    const canvas = render(
      <ServerProfile
        background={background}
        server={server}
        serverLogo={serverLogo}
        t={t}
      />,
      getTheme(user)
    );

    const buffer = await canvas.toBuffer("png");

    return {
      files: [
        {
          name: "server.png",
          data: buffer,
          type: "image/png",
          description: t("altText.server", { server: server.hostname ?? tag }),
        },
      ],
    };
  }

  async #getServer(tag: string) {
    tag = tag.toLowerCase();
    const [hostname] = tag.split(":");

    const mappedServer = this.#mappings.find(
      (s) =>
        s.name.toLowerCase() === tag ||
        s.addresses.some(
          (address) => hostname === address || hostname.endsWith(`.${address}`)
        )
    );

    const server: Server | null = await fetch(
      `${SERVER_STATUS_API_URL}${mappedServer?.primaryAddress ?? tag}`,
      { signal: AbortSignal.timeout(SERVER_REQUEST_TIMEOUT) }
    )
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);

    if (!server || !server.online) throw new ErrorMessage("errors.invalidServer");

    server.hostname = mappedServer?.primaryAddress ?? server.hostname;
    server.name = mappedServer?.name ?? server.hostname;
    server.mapping = mappedServer;

    return server;
  }
}
