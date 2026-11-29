/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE } from "~/i18n/locales";
import { headingText } from "~/features/game/game-page";
import { imageSize } from "@statsify/profiles/protocol";
import { NotFound } from "~/components/not-found";
import { ORPCError } from "@orpc/client";
import { SANS_PRELOAD } from "~/lib/fonts";
import { REDIRECT_HEADERS, possessive } from "~/lib/player-route";
import { cacheHeaders } from "~/lib/cache";
import { cacheNotFoundResponse } from "~/lib/response";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { createI18n } from "~/i18n/i18n";
import {
  gamePageQuery,
  modeSearch,
  periodSearch,
  prefetchStatsGame,
  submodeSearch,
  unfurlCard,
} from "~/features/game/game-data";
import { StatsView } from "~/features/game/stats";
import { localeData, socialMeta } from "~/lib/social-meta";
import { removeFormatting } from "@statsify/util/util";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";

/**
 * As the player page: fresh for a minute, stale for ten, and served stale for a
 * day if the API is down.
 */
const EDGE_CACHE =
  "max-age=60, stale-while-revalidate=600, stale-if-error=86400";

/**
 * A search parameter as typed (the router reads `?mode=4v4` as a string and
 * `?mode=123` as a number); the API checks it.
 */
const param = z
  .unknown()
  .transform((raw) =>
    typeof raw === "string" || typeof raw === "number"
      ? String(raw).slice(0, 32) || undefined
      : undefined,
  )
  .optional();

const SearchSchema = z.object({ mode: param, submode: param, period: param });

export const Route = createFileRoute("/{-$locale}/player/$name/$game")({
  validateSearch: SearchSchema,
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
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    prefetchStatsGame(queryClient, game);
    const page = await queryClient
      .ensureQueryData(
        gamePageQuery(
          identity.uuid,
          game,
          deps.mode,
          deps.submode,
          deps.period,
        ),
      )
      .catch((error) => {
        // A game without a page, a mode or submode it doesn't have, or a name
        // too long to be either.
        if (
          error instanceof ORPCError &&
          (error.code === "NOT_FOUND" || error.code === "BAD_REQUEST")
        )
          return null;
        throw error;
      });

    if (!page) {
      cacheNotFoundResponse("max-age=300");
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
        statusCode: 301,
        headers: REDIRECT_HEADERS,
      });
    }

    const heading = await (
      await import("~/features/game/stats")
    ).statsHeading(page);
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
      unfurl: imageSize(unfurlCard(page), "og"),
    };
  },
  staleTime: 60_000,
  head: ({ loaderData, matches }) => {
    if (!loaderData) {
      return {
        meta: [
          {
            title: createI18n(
              DEFAULT_LOCALE,
              localeData(matches)?.resources ?? {},
            ).t("meta.notFound.page"),
          },
        ],
        links: [SANS_PRELOAD],
      };
    }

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
    const title = `${possessive(username)} ${when}${card} | Statsify`;
    const description = `View ${possessive(username)} Hypixel ${gameName}${modeName ? ` ${modeName}` : ""} stats on Statsify.`;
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

    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(origin
          ? socialMeta({
              origin,
              path,
              title,
              description,
              image,
              imageSize: unfurl,
              type: "profile",
            })
          : []),
      ],
      links: [{ rel: "icon", href: `/api/skin/head?uuid=${uuid}&size=32` }],
    };
  },
  headers: () => cacheHeaders(EDGE_CACHE),
  notFoundComponent: () => <NotFound />,
  component: GamePage,
});

function GamePage() {
  const { uuid, game } = Route.useLoaderData();
  const { mode, submode, period } = Route.useSearch();
  const { data: page } = useSuspenseQuery(
    gamePageQuery(uuid, game, mode, submode, period),
  );

  return <StatsView page={page} />;
}
