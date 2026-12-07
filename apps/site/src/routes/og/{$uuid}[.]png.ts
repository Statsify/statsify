/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { parseGameImage, playerImageResponse } from "~/server/images.server";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/og/{$uuid}.png")({
  server: {
    handlers: {
      GET: ({ params, request }) => {
        const game = parseGameImage(new URL(request.url).searchParams);
        if (game === null) return new Response(null, { status: 404 });
        return playerImageResponse(request, params.uuid, "og", game);
      },
    },
  },
});
