/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getRequest, getRequestIP } from "@tanstack/react-start/server";

// Only the Cloudflare Tunnel reaches the site on 127.0.0.1, so this header can't be forged.
export function clientIp(): string {
  return getRequest().headers.get("cf-connecting-ip") ?? getRequestIP() ?? "unknown";
}
