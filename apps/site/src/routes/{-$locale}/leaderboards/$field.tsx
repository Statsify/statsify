/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  PageBackground,
  backgroundFor,
  preloadBackground,
} from "~/components/ui/background";
import { LeaderboardIndex } from "~/features/leaderboards/leaderboard-index";
import { LeaderboardStream } from "~/features/leaderboards/leaderboard-stream";
import { Link, createFileRoute } from "@tanstack/react-router";
import { NotFound } from "~/components/not-found";
import { cacheHeaders } from "~/lib/cache";
import { DEFAULT_LOCALE } from "~/i18n/locales";
import { createI18n } from "~/i18n/i18n";
import { loadGlossaryWords } from "~/features/content/content-data";
import { hasGameIcon } from "~/components/ui/game-icon";
import {
  isGameKey,
  leaderboardVisitKey,
  loadLeaderboardGame,
  loadLeaderboardPage,
  streamView,
  type LeaderboardView,
} from "~/features/leaderboards/leaderboard-data";
import {
  type Crumb,
  SEARCH_DESCRIPTION_MAX,
  canonicalLink,
  localeData,
  notFoundMeta,
  socialMeta,
  statsDescription,
  valueText,
} from "~/lib/social-meta";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { formatNumber, removeFormatting } from "@statsify/util/util";
import { useTranslation } from "react-i18next";
import type { LeaderboardGame } from "@statsify/contract";
import type { GlossaryWords } from "~/i18n/i18n.server";
import type { QueryClient } from "@tanstack/react-query";

function countingNumber(raw: unknown): number | undefined {
  if (
    typeof raw !== "number" &&
    !(typeof raw === "string" && /^\d+$/.test(raw))
  )
    return undefined;
  const number = Number(raw);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

const pageNumber = (raw: unknown) => {
  const page = countingNumber(raw);
  return page && page > 1 ? page : undefined;
};

// The router parses `?around=123` to a number.
const aroundName = (raw: unknown) =>
  (typeof raw === "string" || typeof raw === "number"
    ? String(raw).trim().slice(0, 36)
    : "") || undefined;

// Not a zod schema, since every page's first load carries the routes' search
// parsing.
const validateSearch = (
  search: Record<string, unknown>,
): { page?: number; around?: string; position?: number; mode?: string } => ({
  page: pageNumber(search.page),
  around: aroundName(search.around),
  position: countingNumber(search.position),
  mode:
    typeof search.mode === "string" && search.mode.length <= 32
      ? search.mode
      : undefined,
});

const gameTabIcon = (loaderData: unknown) => {
  const data = loaderData as RouteData | undefined;
  const game = data?.kind === "game" ? data.game.game : data?.page.game;
  return game && hasGameIcon(game) ? `/games/${game}.png` : undefined;
};

interface Explanation {
  key: string;
  text: string;
}

type RouteData =
  | ({ kind: "board"; explanation?: Explanation } & LeaderboardView)
  | { kind: "game"; game: LeaderboardGame };

/**
 * The board, with its stat's words: asked for beside it, not after it, since
 * the browser fetches every stat's at once.
 * A page the visit's stream already loaded comes from there.
 */
async function loadBoard(
  queryClient: QueryClient,
  field: string,
  deps: { page: number; around?: string; position?: number },
  words: Promise<GlossaryWords>,
  visitKey: string | undefined,
): Promise<RouteData> {
  const loaded = streamView(queryClient, field, visitKey, deps);
  const [view, glossary] = await Promise.all([
    loaded ?? loadLeaderboardPage(queryClient, field, deps),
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
    position: search.position,
  }),
  context: ({ location, params, preload }) => ({
    visitKey: preload
      ? undefined
      : leaderboardVisitKey(location.state, params.field),
  }),
  // The router rebuilds route context on hydration and reuses it on navigation.
  beforeLoad: ({ location, params, preload }) =>
    import.meta.env.SSR
      ? undefined
      : {
          visitKey: preload
            ? undefined
            : leaderboardVisitKey(location.state, params.field),
        },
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
    return loadBoard(
      context.queryClient,
      params.field,
      deps,
      words,
      context.visitKey,
    );
  },
  staleTime: 60_000,
  staticData: { tabIcon: gameTabIcon },
  head: ({ loaderData, match, matches }) => {
    const locale = localeData(matches);
    // Titles and descriptions in English, from the server's `site.json`.
    const words = createI18n(DEFAULT_LOCALE, locale?.resources ?? {});
    if (!loaderData)
      return { meta: notFoundMeta(words.t("meta.notFound.leaderboard")) };

    const origin = locale?.origin;
    // The trail goes through the list of every board, then the crumbs `above`
    // the page.
    const boards: Crumb = {
      name: words.t("leaderboards.title"),
      path: "/leaderboards",
    };
    const unfurl = (
      path: string,
      title: string,
      description: string,
      name: string,
      above: Crumb[] = [],
    ) =>
      origin
        ? socialMeta({
            origin,
            path,
            title,
            description,
            image: "/images/og-home.png",
            trail: { above: [boards, ...above], name },
          })
        : [];
    const canonical = (path: string) =>
      origin ? [canonicalLink(origin, path)] : [];

    if (loaderData.kind === "game") {
      const name = removeFormatting(loaderData.game.formatted);
      const title = words.t("meta.leaderboard.gameTitle", { game: name });
      const description = words.t("meta.leaderboard.gameDescription", {
        game: name,
      });
      const path = `/leaderboards/${match.params.field}`;

      return {
        meta: [
          { title },
          { name: "description", content: description },
          ...(match.search.mode
            ? [{ name: "robots", content: "noindex" }]
            : []),
          ...unfurl(path, title, description, name),
        ],
        links: canonical(match.pathname),
      };
    }

    const { page } = loaderData;
    const name = removeFormatting(page.formatted);
    const title = words.t("meta.leaderboard.title", { name });
    const fallback = words.t("meta.leaderboard.description", { name });
    // A link preview shows the rows the link opens on: the player it's around,
    // else the page's first three. A board
    // that hides its own stat (BedWars Level) shows it in the name, and its
    // first column is another stat.
    const highlighted = page.rows.filter((row) => row.highlight);
    const ownValue = page.columns[0]?.field === page.field;
    const parts = (
      highlighted.length > 0 ? highlighted : page.rows.slice(0, 3)
    ).map(
      (row) =>
        `#${formatNumber(row.position, DEFAULT_LOCALE)} ${removeFormatting(row.name)}${ownValue ? ` ${valueText(row.values[0])}` : ""}`,
    );
    const rows = statsDescription(parts);
    const lead = words.t("meta.leaderboard.lead", { name });
    const description =
      statsDescription(parts, { lead, max: SEARCH_DESCRIPTION_MAX }) ||
      fallback;
    const { page: number, around, position } = match.search;
    const query = new URLSearchParams({
      ...(number && { page: String(number) }),
      ...(around && { around }),
      ...(position && { position: String(position) }),
    });
    const path = `/leaderboards/${page.field}${query.size > 0 ? `?${query}` : ""}`;
    // Under its game's crumb, the board without the game's name it starts with,
    // or its dash after it (Arcade - Coins).
    const game = page.index?.name;
    const index = page.index
      ? [{ name: page.index.name, path: `/leaderboards/${page.index.key}` }]
      : [];
    const board =
      game && name.startsWith(`${game} `)
        ? name.slice(game.length).replace(/^ (?:- )?/, "")
        : name;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(loaderData.noindex ? [{ name: "robots", content: "noindex" }] : []),
        ...unfurl(path, title, rows || fallback, board, index),
      ],
      // A page past the first is its own `?page=`, however the URL picked it.
      links: canonical(
        page.page > 0
          ? `${match.pathname}?page=${page.page + 1}`
          : match.pathname,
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
  const { visitKey } = Route.useRouteContext();
  return data.kind === "game" ? (
    <GameIndexPage game={data.game} />
  ) : (
    <LeaderboardPage key={visitKey} view={data} visitKey={visitKey ?? ""} />
  );
}

function GameIndexPage({ game }: { game: LeaderboardGame }) {
  const { t } = useTranslation();
  const { mode } = Route.useSearch();
  const groups = game.modes.map(({ key, name, leaderboards }) => {
    const heading = name ?? t("leaderboards.gameWide");
    return { key, game: null, name: heading, formatted: heading, leaderboards };
  });
  const open = groups.find(({ key }) => key === mode)?.key ?? groups[0]?.key;

  return (
    <div className="relative grow">
      <PageBackground
        background={backgroundFor(game.key)}
        viewport
        mask="linear-gradient(rgb(255 255 255) 20%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="w-container flex flex-col gap-6 px-4 py-12 text-mc-white md:px-8">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-center text-mc-2 lg:text-mc-3 font-bold">
            <MinecraftText>
              {t("leaderboards.gameTitle", { game: game.formatted })}
            </MinecraftText>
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
  view,
  visitKey,
}: {
  view: LeaderboardView & { explanation?: Explanation };
  visitKey: string;
}) {
  const { t } = useTranslation();
  const { page, explanation } = view;

  return (
    <div className="relative grow">
      <PageBackground
        background="general"
        viewport
        mask="linear-gradient(rgb(255 255 255) 30%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-center text-mc-2 lg:text-mc-3 font-bold">
            <MinecraftText>{page.formatted}</MinecraftText>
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
        </div>
        <LeaderboardStream view={view} visitKey={visitKey} />
      </div>
    </div>
  );
}
