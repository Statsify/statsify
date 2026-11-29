/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE } from "~/i18n/locales";
import { backgroundFor, preloadBackground } from "~/components/ui/background";
import { imageSize, pageCard } from "@statsify/profiles/protocol";
import { NotFound } from "~/components/not-found";
import {
  EDGE_CACHE,
  REDIRECT_HEADERS,
  notFoundHead,
  possessive,
} from "~/lib/player-route";
import { orNull } from "~/lib/orpc";
import { cacheHeaders } from "~/lib/cache";
import { cacheNotFoundResponse } from "~/lib/response";
import {
  Link,
  createFileRoute,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { LABEL_NAMESPACES, createI18n } from "~/i18n/i18n";
import { getAliasedGameKey } from "~/features/leaderboards/leaderboard-list";
import {
  gameContentQuery,
  gamePageQuery,
  headingText,
  modeSearch,
  periodSearch,
  prefetchStatsGame,
  submodeSearch,
} from "~/features/game/game-data";
import { StatsView } from "~/features/game/stats";
import {
  SEARCH_DESCRIPTION_MAX,
  localeData,
  socialMeta,
  statText,
  statsDescription,
} from "~/lib/social-meta";
import { playerTabIcon } from "~/lib/tab-icon";
import { formatNumber, removeFormatting } from "@statsify/util/util";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

// The router reads `?mode=123` as a number, and the API checks the value.
const searchParam = (raw: unknown) =>
  typeof raw === "string" || typeof raw === "number"
    ? String(raw).slice(0, 32) || undefined
    : undefined;

// Not a zod schema, since every first load carries the routes' search parsing.
const validateSearch = (
  search: Record<string, unknown>,
): { mode?: string; submode?: string; period?: string } => ({
  mode: searchParam(search.mode),
  submode: searchParam(search.submode),
  period: searchParam(search.period),
});

export const Route = createFileRoute("/{-$locale}/player/$name/$game")({
  validateSearch,
  loaderDeps: ({ search }) => ({
    mode: search.mode,
    submode: search.submode,
    period: search.period,
  }),
  loader: async ({
    params,
    deps,
    context: { player: identity, queryClient },
  }) => {
    // Another casing of the game lands on its key, as the layout lands the name
    // on the current one.
    const game = params.game.toLowerCase();

    if (game !== params.game) {
      throw redirect({
        to: "/{-$locale}/player/$name/$game",
        params: { name: identity.username, game },
        search: { mode: deps.mode, submode: deps.submode, period: deps.period },
        // A search's history state goes along, as on the player page.
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    // The bot's General is the player page itself.
    if (game === "general") {
      throw redirect({
        to: "/{-$locale}/player/$name",
        params: { name: identity.username },
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    preloadBackground(backgroundFor(game));
    prefetchStatsGame(queryClient, game);
    const load = (key: string) =>
      // A game without a page, a mode or submode it doesn't have, or a name too
      // long to be either.
      orNull(
        queryClient.ensureQueryData(
          gamePageQuery(
            identity.uuid,
            key,
            deps.mode,
            deps.submode,
            deps.period,
          ),
        ),
        ["NOT_FOUND", "BAD_REQUEST"],
      );
    const page = await load(game);

    if (!page) {
      // The short names the bot's users type (`/player/anrie/bw`) land on the
      // game they stand for, where it has a page.
      const key = getAliasedGameKey(game);

      if (key && (await load(key))) {
        throw redirect({
          to: "/{-$locale}/player/$name/$game",
          params: { name: identity.username, game: key },
          search: {
            mode: deps.mode,
            submode: deps.submode,
            period: deps.period,
          },
          state: true,
          statusCode: 301,
          headers: REDIRECT_HEADERS,
        });
      }

      cacheNotFoundResponse();
      throw notFound();
    }

    // The first mode, submode and period live at the URL without them. A period
    // the mode doesn't have (Monthly, kept
    // from another mode) and a key in another case (`?mode=SOLO`) land on the
    // page's own.
    const mode = modeSearch(page, page.mode);
    const submode = submodeSearch(page, page.submode);
    const period = periodSearch(page, page.period);

    if (
      deps.mode !== mode ||
      deps.submode !== submode ||
      deps.period !== period
    ) {
      throw redirect({
        to: "/{-$locale}/player/$name/$game",
        params: { name: identity.username, game },
        search: { mode, submode, period },
        state: true,
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    const { heading, level, cells } = await (
      await import("~/features/game/stats")
    ).statsHeadline(
      page,
      await queryClient.ensureQueryData(gameContentQuery(game)),
    );
    // The card's title in plain text, without the mode on the game's first
    // page.
    const titled = mode || submode ? heading : { ...heading, mode: null };

    return {
      ...identity,
      game,
      mode,
      submode,
      period,
      heading: { game: page.game, heading: titled },
      gameName: removeFormatting(page.game.name),
      modeName: titled.mode ? removeFormatting(titled.mode) : undefined,
      updatedAt: page.updatedAt,
      unfurl: imageSize(pageCard(page), "og"),
      headline: {
        level,
        cells: cells.map(
          ({ label, name, params, value, hidden, suffix, of }) => ({
            label,
            name,
            params,
            value,
            hidden,
            suffix,
            of,
          }),
        ),
      },
    };
  },
  staleTime: 60_000,
  staticData: { tabIcon: playerTabIcon },
  head: ({ loaderData, matches }) => {
    if (!loaderData)
      return notFoundHead(
        createI18n(DEFAULT_LOCALE, localeData(matches)?.resources ?? {}).t(
          "meta.notFound.page",
        ),
      );

    const {
      username,
      uuid,
      updatedAt,
      game,
      mode,
      submode,
      period,
      heading,
      gameName,
      modeName,
      unfurl,
      headline,
    } = loaderData;
    const locale = localeData(matches);
    // The card's title in plain text, its words (`game.stats`) in English like
    // the rest, from the server's `site.json`.
    const words = createI18n(DEFAULT_LOCALE, locale?.resources ?? {});
    const card = removeFormatting(headingText(heading, (key) => words.t(key)))
      .replaceAll(/\s+/g, " ")
      .trim();
    // The card names no period (the switcher does), so the title does: "Daily
    // Quests (SkyWars)".
    const when = period ? `${words.t(`game.periodNames.${period}`)} ` : "";
    const name = possessive(username);
    const gameTitle = words.t("meta.game.title", {
      name,
      page: `${when}${card}`,
    });
    // The game's own level or prefix first, as its card formats it: "[223✫]
    // anrie's BedWars Stats". Not a title (Duels'
    // "Bridge Legend III"), which reads as part of the name.
    const level =
      headline.level?.label === "stats.title"
        ? undefined
        : headline.level?.value;
    const title = level
      ? words.t("meta.levelFirst", {
          level: removeFormatting(level),
          title: gameTitle,
        })
      : gameTitle;
    const gameAndMode = `${gameName}${modeName ? ` ${modeName}` : ""}`;
    const fallback = words.t("meta.game.description", {
      name,
      game: gameAndMode,
    });
    const origin = locale?.origin;
    const query = new URLSearchParams({
      ...(mode && { mode }),
      ...(submode && { submode }),
      ...(period && { period }),
    });
    const path = `/player/${username}/${game}${query.size > 0 ? `?${query}` : ""}`;

    const unfurlQuery = new URLSearchParams({
      game,
      ...(mode && { mode }),
      ...(submode && { submode }),
      ...(period && { period }),
      v: String(updatedAt),
    });
    const image = `/og/${uuid}.png?${unfurlQuery}`;

    // A link preview without the card still shows the numbers: the stats'
    // labels as the page shows them, in English.
    const label = (key: string, params?: Record<string, string>) =>
      words.t(key, { ns: LABEL_NAMESPACES, ...params });
    const parts = [
      ...(headline.level
        ? [statText(label(headline.level.label), headline.level.value)]
        : []),
      ...headline.cells.map((cell) =>
        statText(
          cell.name === undefined
            ? label(cell.label, cell.params)
            : removeFormatting(cell.name),
          cell.hidden ? words.t("default:stats.hidden") : cell.value,
          `${cell.suffix ?? ""}${cell.of === undefined ? "" : `/${formatNumber(cell.of, DEFAULT_LOCALE)}`}`,
        ),
      ),
    ];
    const stats = statsDescription(parts);
    const lead = words.t("meta.game.lead", { name, game: gameAndMode });
    const description =
      statsDescription(parts, { lead, max: SEARCH_DESCRIPTION_MAX }) ||
      fallback;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(origin
          ? socialMeta({
              origin,
              path,
              title,
              description: stats || fallback,
              image,
              imageSize: unfurl,
              type: "profile",
              // The game alone, whatever the mode or period.
              trail: {
                above: [{ name: username, path: `/player/${username}` }],
                name: gameName,
              },
            })
          : []),
      ],
    };
  },
  headers: () => cacheHeaders(EDGE_CACHE),
  notFoundComponent: GameNotFound,
  component: GamePage,
});

// The name in the URL is canonical by now.
function GameNotFound() {
  const { t } = useTranslation();
  const { name } = Route.useParams();
  return (
    <NotFound
      back={
        <Link to="/{-$locale}/player/$name" params={{ name }}>
          {t("notFound.backProfile", { name })}
        </Link>
      }
    />
  );
}

function GamePage() {
  const { uuid, game } = Route.useLoaderData();
  const { mode, submode, period } = Route.useSearch();
  const { data: page } = useSuspenseQuery(
    gamePageQuery(uuid, game, mode, submode, period),
  );

  return <StatsView page={page} />;
}
