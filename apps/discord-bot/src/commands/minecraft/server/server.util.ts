/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getBackground } from "@statsify/assets";
import { loadImage } from "@statsify/rendering";

export interface Server {
  ip: string;
  port: number;
  debug: {
    ping: boolean;
    query: boolean;
    srv: boolean;
    querymismatch: boolean;
    cnameinsrv: boolean;
    animatedmotd: boolean;
    cachetime: number;
    apiversion: number;
  };
  motd: {
    raw: string[];
    clean: string[];
    html: string[];
  };
  players: {
    online: number;
    max: number;
  };
  version?: string;
  online: boolean;
  protocol?: { version: number; name?: string };
  hostname: string;
  name: string;
  icon?: string;
  ping: number;
  mapping?: ServerMappingsServer;
}

export interface ServerMappingsServer {
  id: string;
  name: string;
  addresses: string[];
  primaryAddress: string;
  inactive: boolean;
  enriched: boolean;
}

const SERVER_MAPPINGS_CDN_URL = "https://servermappings.lunarclientcdn.com";

export const SERVER_REQUEST_TIMEOUT = 10_000;

export async function getServerMappings() {
  const servers: ServerMappingsServer[] = await fetch(`${SERVER_MAPPINGS_CDN_URL}/servers.json`, {
    signal: AbortSignal.timeout(SERVER_REQUEST_TIMEOUT),
  })
    .then((response) => (response.ok ? response.json() : []))
    .catch(() => []);

  return servers.filter((s) => !s.inactive && s.enriched);
}

export async function getServerBackground(server?: ServerMappingsServer) {
  if (!server?.id || !server?.enriched) return getBackground("minecraft", "overall");

  try {
    const background = await loadImage(`${SERVER_MAPPINGS_CDN_URL}/backgrounds/${server.id}.png`);
    return background;
  } catch {
    return getBackground("minecraft", "overall");
  }
}
