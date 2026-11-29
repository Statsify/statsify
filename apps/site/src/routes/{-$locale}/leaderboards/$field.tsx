/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Background } from "~/components/ui/background";
import { FindPlayer, LeaderboardTable, PageNav } from "~/features/leaderboards/leaderboard-table";
import { LeaderboardSkeleton } from "~/features/leaderboards/leaderboard-skeleton";
import { SANS_PRELOAD } from "~/lib/fonts";
import { cacheHeaders } from "~/lib/cache";
import { canonicalLink, localeData } from "~/lib/social-meta";
import { createFileRoute } from "@tanstack/react-router";
import { loadLeaderboardPage } from "~/features/leaderboards/leaderboard-data";
import { z } from "zod";

/** Counted from 1, as the page shows it; anything else is the first page. */
const pageNumber = (raw: unknown) => {
  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 1 ? page : undefined;
};

/** The router parses `?around=123` to a number. */
const aroundName = (raw: unknown) =>
  (typeof raw === "string" || typeof raw === "number" ? String(raw).trim().slice(0, 36) : "") || undefined;

/** `?page=` is left out of URLs for the first page; `?around=<name or UUID>` anchors on a player. */
const SearchSchema = z.object({
  page: z.unknown().transform(pageNumber).optional(),
  around: z.unknown().transform(aroundName).optional(),
});

export const Route = createFileRoute("/{-$locale}/leaderboards/$field")({
  validateSearch: SearchSchema,
  // The API counts pages from 0.
  loaderDeps: ({ search }) => ({ page: (search.page ?? 1) - 1, around: search.around }),
  loader: ({ params, deps }) => loadLeaderboardPage(params.field, deps),
  staleTime: 60_000,
  head: ({ loaderData, match, matches }) => {
    if (!loaderData) return { meta: [{ title: "Leaderboard Not Found | Statsify" }] };

    const { name, page } = loaderData.page;
    const origin = localeData(matches)?.origin;
    // A page past the first is its own `?page=`, however the URL picked it.
    const canonical = page > 0 ? `${match.pathname}?page=${page + 1}` : match.pathname;

    return {
      meta: [
        { title: `${name} Leaderboard | Statsify` },
        { name: "description", content: `The top Hypixel players by ${name} on Statsify.` },
        ...(loaderData.noindex ? [{ name: "robots", content: "noindex" }] : []),
      ],
      links: [SANS_PRELOAD, ...(origin ? [canonicalLink(origin, canonical)] : [])],
    };
  },
  headers: () => cacheHeaders("max-age=60, stale-while-revalidate=600"),
  pendingComponent: LeaderboardSkeleton,
  component: LeaderboardPage,
});

function LeaderboardPage() {
  const { field } = Route.useParams();
  const { page, miss } = Route.useLoaderData();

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
        <h1 className="text-center text-mc-2 lg:text-mc-3 font-bold">{page.name}</h1>
        <FindPlayer field={field} miss={miss} />
        <LeaderboardTable page={page} />
        <PageNav field={field} page={page.page} pages={page.pages} />
      </div>
    </div>
  );
}
