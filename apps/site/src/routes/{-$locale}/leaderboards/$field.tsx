/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  Background,
  backgroundFor,
  preloadBackground,
} from "~/components/ui/background";
import { FindPlayer, PageNav } from "~/features/leaderboards/leaderboard-table";
import { LeaderboardCards } from "~/features/leaderboards/leaderboard-cards";
import { LeaderboardIndex } from "~/features/leaderboards/leaderboard-index";
import { Link, createFileRoute } from "@tanstack/react-router";
import { NotFound } from "~/components/not-found";
import { cacheHeaders } from "~/lib/cache";
import { canonicalLink, localeData } from "~/lib/social-meta";
import { loadGlossaryWords } from "~/features/content/content-data";
import {
  isGameKey,
  loadLeaderboardGame,
  loadLeaderboardPage,
  type LeaderboardView,
} from "~/features/leaderboards/leaderboard-data";
import { useTranslation } from "react-i18next";
import type { LeaderboardGame } from "@statsify/contract";
import type { GlossaryWords } from "~/i18n/i18n.server";
import type { QueryClient } from "@tanstack/react-query";

const pageNumber = (raw: unknown) => {
  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 1 ? page : undefined;
};

// The router parses `?around=123` to a number.
const aroundName = (raw: unknown) =>
  (typeof raw === "string" || typeof raw === "number"
    ? String(raw).trim().slice(0, 36)
    : "") || undefined;

// Not a zod schema, since every first load carries the routes' search parsing.
const validateSearch = (
  search: Record<string, unknown>,
): { page?: number; around?: string; mode?: string } => ({
  page: pageNumber(search.page),
  around: aroundName(search.around),
  mode:
    typeof search.mode === "string" && search.mode.length <= 32
      ? search.mode
      : undefined,
});

interface Explanation {
  key: string;
  text: string;
}

type RouteData =
  | ({ kind: "board"; explanation?: Explanation } & LeaderboardView)
  | { kind: "game"; game: LeaderboardGame };

async function loadBoard(
  queryClient: QueryClient,
  field: string,
  deps: { page: number; around?: string },
  words: Promise<GlossaryWords>,
): Promise<RouteData> {
  const [view, glossary] = await Promise.all([
    loadLeaderboardPage(queryClient, field, deps),
    words,
  ]);
  const key = view.page.glossary;
  const text = key ? glossary[key]?.text : undefined;
  return {
    kind: "board",
    ...view,
    ...(key && text && { explanation: { key, text } }),
  };
}

export const Route = createFileRoute("/{-$locale}/leaderboards/$field")({
  validateSearch,
  // The API counts pages from 0. The mode only opens a group, so it isn't a
  // dependency.
  loaderDeps: ({ search }) => ({
    page: (search.page ?? 1) - 1,
    around: search.around,
  }),
  loader: async ({
    params,
    deps,
    context,
    parentMatchPromise,
  }): Promise<RouteData> => {
    if (isGameKey(params.field)) {
      preloadBackground(backgroundFor(params.field));
      return { kind: "game", game: await loadLeaderboardGame(params.field) };
    }
    const words = parentMatchPromise.then(({ loaderData }) =>
      loadGlossaryWords({
        queryClient: context.queryClient,
        locale: context.locale,
        hash: loaderData?.glossaryHash ?? "",
      }),
    );
    return loadBoard(context.queryClient, params.field, deps, words);
  },
  staleTime: 60_000,
  head: ({ loaderData, match, matches }) => {
    if (!loaderData)
      return { meta: [{ title: "Leaderboard Not Found | Statsify" }] };

    const origin = localeData(matches)?.origin;
    const canonical = (path: string) =>
      origin ? [canonicalLink(origin, path)] : [];

    if (loaderData.kind === "game") {
      const { name } = loaderData.game;
      return {
        meta: [
          { title: `${name} Leaderboards | Statsify` },
          {
            name: "description",
            content: `Every ${name} leaderboard on Statsify, by mode.`,
          },
          ...(match.search.mode
            ? [{ name: "robots", content: "noindex" }]
            : []),
        ],
        links: canonical(match.pathname),
      };
    }

    const { name, page } = loaderData.page;

    return {
      meta: [
        { title: `${name} Leaderboard | Statsify` },
        {
          name: "description",
          content: `The top Hypixel players by ${name} on Statsify.`,
        },
        ...(loaderData.noindex ? [{ name: "robots", content: "noindex" }] : []),
      ],
      // A page past the first is its own `?page=`, however the URL picked it.
      links: canonical(
        page > 0 ? `${match.pathname}?page=${page + 1}` : match.pathname,
      ),
    };
  },
  // A game's index is schema metadata, cached as long as `/leaderboards`.
  headers: ({ loaderData }) =>
    cacheHeaders(
      loaderData?.kind === "game"
        ? "max-age=3600, stale-while-revalidate=86400"
        : "max-age=60, stale-while-revalidate=600",
    ),
  // Its own boundary, so an unknown field 404s inside the layout rather than
  // replacing it.
  notFoundComponent: BoardNotFound,
  component: LeaderboardRoute,
});

function BoardNotFound() {
  const { t } = useTranslation();
  return (
    <NotFound
      back={
        <Link to="/{-$locale}/leaderboards">{t("notFound.backBoards")}</Link>
      }
    />
  );
}

function LeaderboardRoute() {
  const data = Route.useLoaderData();
  return data.kind === "game" ? (
    <GameIndexPage game={data.game} />
  ) : (
    <LeaderboardPage view={data} />
  );
}

function GameIndexPage({ game }: { game: LeaderboardGame }) {
  const { t } = useTranslation();
  const { mode } = Route.useSearch();
  const groups = game.modes.map(({ key, name, leaderboards }) => ({
    key,
    game: null,
    name: name ?? t("leaderboards.gameWide"),
    leaderboards,
  }));
  const open = groups.find(({ key }) => key === mode)?.key ?? groups[0]?.key;

  return (
    <div className="relative grow">
      <Background
        background={backgroundFor(game.key)}
        priority
        viewport
        className="h-full"
        mask="linear-gradient(rgb(255 255 255) 20%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="absolute h-full w-full bg-[rgb(17_17_17_/0.7)] -z-10" />
      <div className="w-container flex flex-col gap-6 px-4 py-12 text-mc-white md:px-8">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-center text-mc-2 lg:text-mc-3 font-bold">
            {t("leaderboards.gameTitle", { game: game.name })}
          </h1>
          <Link
            to="/{-$locale}/leaderboards"
            className="inline-flex min-h-11 items-center text-mc-1.5 text-mc-yellow underline underline-offset-2"
          >
            {t("leaderboards.all")}
          </Link>
        </div>
        <LeaderboardIndex groups={groups} open={open} />
      </div>
    </div>
  );
}

function LeaderboardPage({
  view: { page, miss, explanation },
}: {
  view: LeaderboardView & { explanation?: Explanation };
}) {
  const { t } = useTranslation();
  const { field } = Route.useParams();

  return (
    <div className="relative grow">
      <Background
        background="general"
        priority
        className="h-full"
        mask="linear-gradient(rgb(255 255 255) 30%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="absolute h-full w-full bg-[rgb(17_17_17_/0.7)] -z-10" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-center text-mc-2 lg:text-mc-3 font-bold">
            {page.name}
          </h1>
          {page.index && (
            <Link
              to="/{-$locale}/leaderboards/$field"
              params={{ field: page.index.key }}
              search={{ mode: page.index.mode || undefined }}
              hash={page.index.mode || undefined}
              className="inline-flex min-h-11 items-center text-mc-1.5 text-mc-yellow underline underline-offset-2"
            >
              {t("leaderboards.gameTitle", { game: page.index.name })}
            </Link>
          )}
          {explanation && (
            <p className="max-w-200 text-mc-1 text-mc-gray lg:text-mc-1.5">
              {explanation.text}{" "}
              <Link
                to="/{-$locale}/glossary"
                hash={explanation.key}
                className="relative text-mc-yellow underline underline-offset-2 after:absolute after:-inset-x-2 after:-inset-y-4 after:min-h-11 after:min-w-11"
              >
                {t("leaderboards.glossary")}
              </Link>
            </p>
          )}
          <p className="max-w-200 text-center text-mc-1 text-mc-gray">
            {t("leaderboards.about", {
              order: t(
                page.sort === "ASC"
                  ? "leaderboards.lowestFirst"
                  : "leaderboards.highestFirst",
              ),
            })}
          </p>
        </div>
        <FindPlayer field={field} miss={miss} />
        <LeaderboardCards page={page} />
        <PageNav field={field} page={page.page} pages={page.pages} />
      </div>
    </div>
  );
}
