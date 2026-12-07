/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createFileRoute } from "@tanstack/react-router";
import { proxySkin, proxyStoredHead } from "~/server/skin.server";

export const Route = createFileRoute("/api/skin/head")({
  server: {
    handlers: {
      // Tab icons get the 32 px face, since browsers smooth a favicon they
      // scale.
      // `?name=` asks for a search suggestion's head.
      GET: ({ request }) => {
        const search = new URL(request.url).searchParams;
        if (search.has("name")) return proxyStoredHead(search);
        return proxySkin("/skin/head/stored", search, {
          size: search.get("size") === "32" ? "32" : "8",
        });
      },
    },
  },
});
