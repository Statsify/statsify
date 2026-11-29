/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import { DEFAULT_LOCALE } from "~/i18n/locales";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { SearchIcon } from "~/components/icons/search";
import { type MouseEvent, type SyntheticEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LeaderboardGroup } from "@statsify/contract";

const localeRoute = getRouteApi("/{-$locale}");

/** "BedWars - Wins" and "BedWars Wins" read "Wins" under their BedWars heading; the filter still sees the game. */
export function withoutGroupPrefix(groups: LeaderboardGroup[]): LeaderboardGroup[] {
  return groups.map((group) => ({
    ...group,
    leaderboards: group.leaderboards.map((leaderboard) => {
      const short = /^ ?-? (.+)$/.exec(leaderboard.name.slice(group.name.length));
      return leaderboard.name.startsWith(group.name) && short ? { ...leaderboard, name: short[1] } : leaderboard;
    }),
  }));
}

/**
 * Every leaderboard grouped by game, each group a closed `<details>` so the 2,700 links cost no layout until
 * opened. The filter matches every word of the query against "<game> <leaderboard>" and opens what's left.
 */
export function LeaderboardIndex({ groups }: { groups: LeaderboardGroup[] }) {
  const { t } = useTranslation();
  const { locale } = localeRoute.useRouteContext();

  // Plain anchors, since a router Link each hydrates measurably slower here.
  const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
  const href = (field: string) => `${prefix}/leaderboards/${encodeURIComponent(field)}`;
  const delegation = useLinkDelegation(locale === DEFAULT_LOCALE ? undefined : locale);
  const [filter, setFilter] = useState("");
  const words = filter.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtering = words.length > 0;

  const visible = groups
    .map((group) => {
      const game = group.name.toLowerCase();
      const leaderboards = group.leaderboards.filter(({ name }) => {
        const text = `${game} ${name.toLowerCase()}`;
        return words.every((word) => text.includes(word));
      });
      return { ...group, leaderboards };
    })
    .filter((group) => group.leaderboards.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex h-11 w-full max-w-200 items-center gap-3 self-center bg-blackify-800 px-3 -outline-offset-2 focus-within:outline-2 focus-within:outline-white/60">
        <SearchIcon className="size-5 shrink-0 text-mc-gray" />
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t("leaderboards.filter")}
          aria-label={t("leaderboards.filter")}
          className="h-full w-full min-w-0 bg-transparent text-mc-1.5 text-white text-ellipsis outline-none placeholder:text-mc-gray selection:bg-white/50"
        />
      </label>
      {visible.length === 0 && (
        <p className="text-mc-1.5 text-mc-gray text-center">{t("leaderboards.noMatches", { query: filter.trim() })}</p>
      )}
      {visible.map((group) => (
        <Box key={group.name} className="content:py-2">
          <details open={filtering} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 text-mc-1.5 font-bold select-none [&::-webkit-details-marker]:hidden">
              {group.game && hasGameIcon(group.game) && <GameIcon game={group.game} />}
              <span className="grow">{group.name}</span>
              <span className="text-mc-gray group-open:rotate-90">{">"}</span>
            </summary>
            {/* One class on the list instead of one per link: there are thousands of them. */}
            <ul {...delegation} className="grid grid-cols-1 pt-2 pb-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:px-3 [&_a]:text-mc-1 [&_a:hover]:bg-white/10 [&_a:hover]:underline">
              {group.leaderboards.map(({ field, name }) => (
                <li key={field}>
                  <a href={href(field)}>{name}</a>
                </li>
              ))}
            </ul>
          </details>
        </Box>
      ))}
    </div>
  );
}

// A router Link's intent delay, so sweeping the pointer doesn't preload every row.
const PRELOAD_DELAY_MS = 50;

// Gives the index's plain anchors a router Link's preload and in-app navigation.
function useLinkDelegation(locale: string | undefined) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const options = (event: SyntheticEvent) => {
    const anchor = event.target instanceof Element ? event.target.closest("a") : null;
    if (!anchor) return;
    const field = decodeURIComponent(anchor.pathname.slice(anchor.pathname.lastIndexOf("/") + 1));
    return { to: "/{-$locale}/leaderboards/$field", params: { locale, field } } as const;
  };

  const preload = (event: SyntheticEvent) => {
    const target = options(event);
    if (target) void router.preloadRoute(target);
  };

  return {
    onFocus: preload,
    onTouchStart: preload,
    onMouseOver: (event: MouseEvent) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => preload(event), PRELOAD_DELAY_MS);
    },
    onMouseOut: () => clearTimeout(timer.current),
    onClick: (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = options(event);
      if (!target) return;
      event.preventDefault();
      void router.navigate(target);
    },
  };
}
