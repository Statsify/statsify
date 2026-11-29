/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ErrorPage } from "~/components/error-page";
import { NotFound } from "~/components/not-found";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { preloadStatsGame } from "~/features/game/game-data";
import { reportRouteError } from "~/lib/sentry";
import { routeTree } from "./routeTree.gen";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import type { StreamState } from "~/features/leaderboards/leaderboard-data";

export interface RouterContext {
  queryClient: QueryClient;
}

// The component gallery (`src/gallery`) exists on the dev server only: a production build drops this branch and the
// gallery's code with it, and `scripts/check-public-output.ts` fails the build if any of it ships.
if (import.meta.env.DEV) await import("./gallery/route").then((gallery) => gallery.addGalleryRoute());

export function getRouter() {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultNotFoundComponent: () => <NotFound />,
    defaultErrorComponent: ErrorPage,
    // On the server, the error page reports a failed loader itself.
    defaultOnCatch: reportRouteError,
    scrollRestoration: true,
    // Hydration doesn't wait for loaders, so a stats page's game loads first.
    dehydrate: (): { game?: string } => {
      const params = router.state.matches.at(-1)?.params;
      return params && "game" in params ? { game: params.game } : {};
    },
    hydrate: async ({ game }) => {
      if (game) await preloadStatsGame(game);
    },
  });

  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }

  interface StaticDataRouteOption {
    tabIcon?: (loaderData: unknown) => string | undefined;
  }

  interface HistoryState {
    /** When the site's search opened the page (`Date.now()`), so its player updates as a bot command would. */
    searchedAt?: number;
    searchDraft?: string;
    /** The leaderboard pages this visit loaded as it scrolled, so Back and the URL's page find them again. */
    leaderboardStream?: StreamState;
  }
}
