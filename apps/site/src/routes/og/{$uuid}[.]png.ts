/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { gameImageOf, playerImageResponse } from "~/server/images.server";
import { NOT_FOUND_EDGE, cacheHeaders } from "~/lib/cache";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/og/{$uuid}.png")({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const game = gameImageOf(new URL(request.url).searchParams);
        if (game === null)
          return new Response(null, {
            status: 404,
            headers: cacheHeaders(NOT_FOUND_EDGE),
          });
        return playerImageResponse(request, params.uuid, "og", game);
      },
    },
  },
});
