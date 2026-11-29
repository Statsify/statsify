/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE } from "~/i18n/locales";
import {
  EDGE_CACHE,
  REDIRECT_HEADERS,
  notFoundHead,
  possessive,
} from "~/lib/player-route";
import {
  Link,
  createFileRoute,
  isNotFound,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { NotFound } from "~/components/not-found";
import { SessionNotFound } from "~/features/session/session-not-found";
import { backgroundFor, preloadBackground } from "~/components/ui/background";
import { cacheHeaders } from "~/lib/cache";
import { cacheNotFoundResponse } from "~/lib/response";
import { createI18n } from "~/i18n/i18n";
import { getAliasedGameKey } from "~/features/leaderboards/leaderboard-list";
import {
  gameContentQuery,
  headingText,
  pageSearch,
  prefetchStatsGame,
  searchParam,
} from "~/features/game/game-data";
import { StatsView } from "~/features/game/stats";
import { localeData, socialMeta } from "~/lib/social-meta";
import { orNull } from "~/lib/orpc";
import { playerTabIcon } from "~/lib/tab-icon";
import { removeFormatting } from "@statsify/util/util";
import {
  sessionGameQuery,
  sessionPageQuery,
} from "~/features/session/session-data";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

const sessionSearch = (
  search: Record<string, unknown>,
): { mode?: string; submode?: string } => ({
  mode: searchParam(search.mode),
  submode: searchParam(search.submode),
});

type Missing = { missing: "session" | "game" };

export const Route = createFileRoute("/{-$locale}/player/$name/session/$game")({
  validateSearch: sessionSearch,
  loaderDeps: ({ search }) => ({ mode: search.mode, submode: search.submode }),
  loader: async ({
    params,
    deps,
    context: { player: identity, queryClient },
  }) => {
    const game = params.game.toLowerCase();

    if (game !== params.game) {
      throw redirect({
        to: "/{-$locale}/player/$name/session/$game",
        params: { name: identity.username, game },
        search: deps,
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    // The player page's panels stand in for the bot's General.
    if (game === "general") {
      throw redirect({
        to: "/{-$locale}/player/$name/session",
        params: { name: identity.username },
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    preloadBackground(backgroundFor(game));
    prefetchStatsGame(queryClient, game);
    const load = (key: string) =>
      orNull(
        queryClient.ensureQueryData(
          sessionGameQuery(identity.uuid, key, deps.mode, deps.submode),
        ),
        ["NOT_FOUND", "BAD_REQUEST"],
      );
    const page = await load(game);

    if (!page) {
      const key = getAliasedGameKey(game);

      if (key && (await load(key))) {
        throw redirect({
          to: "/{-$locale}/player/$name/session/$game",
          params: { name: identity.username, game: key },
          search: deps,
          state: true,
          statusCode: 301,
          headers: REDIRECT_HEADERS,
        });
      }

      const session = await orNull(
        queryClient.ensureQueryData(sessionPageQuery(identity.uuid)),
        ["NOT_FOUND"],
      );
      cacheNotFoundResponse();
      throw notFound({
        data: { missing: session ? "game" : "session" } satisfies Missing,
      });
    }

    const search = pageSearch(page);
    const { mode, submode } = search;

    if (deps.mode !== mode || deps.submode !== submode) {
      throw redirect({
        to: "/{-$locale}/player/$name/session/$game",
        params: { name: identity.username, game },
        search,
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    const [heading] = await Promise.all([
      import("~/features/game/stats").then(({ statsHeading }) =>
        statsHeading(page),
      ),
      queryClient.ensureQueryData(gameContentQuery(game)),
    ]);

    return {
      ...identity,
      game,
      mode,
      submode,
      heading: {
        game: page.game,
        heading: mode || submode ? heading : { ...heading, mode: null },
      },
      gameName: removeFormatting(page.game.name),
    };
  },
  staleTime: 60_000,
  staticData: { tabIcon: playerTabIcon },
  head: ({ loaderData, matches, match }) => {
    const locale = localeData(matches);
    const words = createI18n(DEFAULT_LOCALE, locale?.resources ?? {});
    if (!loaderData) {
      const missing = isNotFound(match.error)
        ? (match.error.data as Missing | undefined)?.missing
        : undefined;
      return notFoundHead(
        words.t(
          missing === "session"
            ? "meta.notFound.session"
            : "meta.notFound.page",
        ),
      );
    }

    const { username, game, mode, submode, heading, gameName } = loaderData;
    const name = possessive(username);
    const card = removeFormatting(headingText(heading, (key) => words.t(key)))
      .replaceAll(/\s+/g, " ")
      .trim();
    const title = words.t("meta.game.title", { name, page: card });
    const description = words.t("meta.session.gameDescription", {
      name,
      game: gameName,
    });
    const query = new URLSearchParams({
      ...(mode && { mode }),
      ...(submode && { submode }),
    });
    const origin = locale?.origin;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        // A session changes with every reset, so its pages aren't indexed.
        { name: "robots", content: "noindex" },
        ...(origin
          ? socialMeta({
              origin,
              path: `/player/${username}/session/${game}${query.size > 0 ? `?${query}` : ""}`,
              title,
              description,
              image: "/images/og-home.png",
              trail: {
                above: [
                  { name: username, path: `/player/${username}` },
                  {
                    name: words.t("session.title"),
                    path: `/player/${username}/session`,
                  },
                ],
                name: gameName,
              },
            })
          : []),
      ],
    };
  },
  headers: () => cacheHeaders(EDGE_CACHE),
  notFoundComponent: ({ data }) =>
    (data as Missing | undefined)?.missing === "session" ? (
      <SessionNotFound />
    ) : (
      <SessionGameNotFound />
    ),
  component: SessionGamePage,
});

function SessionGameNotFound() {
  const { t } = useTranslation();
  const { name } = Route.useParams();
  return (
    <NotFound
      back={
        <Link to="/{-$locale}/player/$name/session" params={{ name }}>
          {t("session.back")}
        </Link>
      }
    />
  );
}

function SessionGamePage() {
  const { uuid, game } = Route.useLoaderData();
  const { mode, submode } = Route.useSearch();
  const { data: page } = useSuspenseQuery(
    sessionGameQuery(uuid, game, mode, submode),
  );

  return <StatsView page={page} />;
}
