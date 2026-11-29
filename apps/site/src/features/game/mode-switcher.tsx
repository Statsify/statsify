/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box, CELL } from "~/components/ui/box";
import { Chevron } from "~/components/icons/chevron";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { cn } from "~/lib/util";
import { GameNav } from "./game-nav";
import {
  type GameFrame,
  type GameScope,
  gameLink,
  modeSearch,
  pageSearch,
  periodSearch,
  submodeSearch,
} from "./game-data";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

// By the option count, not the screen's width, so the server's render and the
// hydrated page agree.
const PHONE_TABS = 4;
const DESKTOP_TABS = 10;

const markWords = (
  counted: NonNullable<GameFrame["modes"][number]["mostPlayed"]>,
) => (counted === "wins" ? "game.mostWins" : "game.mostPlayed");

const SWITCHER_WORDS = {
  mode: { nav: "game.modes", select: "game.mode" },
  submode: { nav: "game.submodes", select: "game.submode" },
  period: { nav: "game.periods", select: "game.period" },
} as const;

export function ModeSwitcher({
  page,
  scope,
  kind = "mode",
}: {
  page: GameFrame;
  scope: GameScope;
  kind?: keyof typeof SWITCHER_WORDS;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const id = useId();
  const periods = (page.periods ?? []).map((key) => ({
    key,
    name: t(`game.periodNames.${key}`),
  }));
  const options: GameFrame["modes"] = {
    mode: page.modes,
    submode: page.submodes,
    period: periods,
  }[kind];
  const current = {
    mode: page.mode,
    submode: page.submode,
    period: page.period ?? null,
  }[kind];
  const { mode, submode, period } = pageSearch(page);
  // A new mode starts on its first submode, in the period shown.
  const search = (key: string) => {
    if (kind === "mode")
      return { mode: modeSearch(page, key), submode: undefined, period };
    if (kind === "submode")
      return { mode, submode: submodeSearch(page, key), period };
    return { mode, submode, period: periodSearch(page, key) };
  };
  const name = (option: (typeof options)[number]) =>
    option.selected ? t("game.selected", { name: option.name }) : option.name;
  const phoneTabs = options.length <= PHONE_TABS;
  const desktopTabs = options.length <= DESKTOP_TABS;
  const marked = options.find((option) => option.mostPlayed)?.mostPlayed;
  // One select stays mounted, so a pick keeps its focus while its page loads.
  const [pick, setPick] = useState(current);
  const [shown, setShown] = useState(current);
  if (shown !== current) {
    setShown(current);
    setPick(current);
  }
  const to = (key: string) => ({
    ...gameLink(scope, page.game.key),
    search: search(key),
  });
  // The picker stays open a moment, so the likely picks load meanwhile: the
  // mode played most, and the first.
  const preload = () => {
    for (const option of new Set([
      options.find((option) => option.mostPlayed),
      options[0],
    ])) {
      if (option && option.key !== current)
        void router.preloadRoute(to(option.key));
    }
  };

  return (
    <nav
      aria-label={t(SWITCHER_WORDS[kind].nav)}
      className={
        kind === "mode"
          ? cn(
              phoneTabs ? "min-w-0 grow basis-0" : "min-w-0 grow basis-48",
              desktopTabs && "md:basis-full",
            )
          : undefined
      }
    >
      {!phoneTabs && (
        // A form, so the select works without the page's scripts.
        <form
          method="get"
          className={cn("flex items-center gap-3", desktopTabs && "md:hidden")}
        >
          {Object.entries(search(current ?? "")).map(
            ([key, value]) =>
              key !== kind &&
              value !== undefined && (
                <input key={key} type="hidden" name={key} value={value} />
              ),
          )}
          <label htmlFor={id} className="shrink-0 text-mc-1 text-mc-gray">
            {t(SWITCHER_WORDS[kind].select)}
          </label>
          <div className="relative min-w-0 grow md:max-w-sm">
            <select
              id={id}
              name={kind}
              value={pick ?? undefined}
              onFocus={preload}
              onPointerDown={preload}
              onChange={(event) => {
                setPick(event.target.value);
                void navigate({
                  ...to(event.target.value),
                  resetScroll: false,
                });
              }}
              className="h-11 w-full min-w-0 appearance-none truncate bg-blackify-800 ps-3 pe-10 text-mc-1.5 text-white focus-visible:focus-ring-inset"
            >
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.mostPlayed
                    ? t(
                        `${markWords(option.mostPlayed)}.${option.selected ? "optionSelected" : "option"}`,
                        { name: option.name },
                      )
                    : name(option)}
                </option>
              ))}
            </select>
            <Chevron className="pointer-events-none absolute end-2 top-1/2 size-6 -translate-y-1/2 rotate-90 text-mc-gray" />
          </div>
          <noscript>
            <button
              type="submit"
              className="h-11 shrink-0 bg-blackify-800 px-3 text-mc-1.5 text-white hover:bg-blackify-700 focus-visible:focus-ring-inset"
            >
              {t("game.go")}
            </button>
          </noscript>
        </form>
      )}
      {desktopTabs && (
        <ul
          className={cn(
            "md:flex md:flex-wrap md:gap-x-1 md:gap-y-2",
            // Segments share a phone's width equally.
            phoneTabs ? "grid auto-cols-fr grid-flow-col gap-x-1" : "hidden",
          )}
        >
          {options.map((option) => (
            <li key={option.key} className="min-w-0">
              <Link
                {...to(option.key)}
                resetScroll={false}
                activeOptions={{ exact: true, includeSearch: true }}
                title={
                  option.mostPlayed &&
                  t(`${markWords(option.mostPlayed)}.${option.mostPlayed}`)
                }
                // A column, so the box grows and segments in one row are the
                // same height when a name wraps.
                className="group flex h-full flex-col"
              >
                <Box
                  className={cn(
                    CELL,
                    "grow text-mc-white/60 group-hover:text-mc-white group-aria-[current=page]:font-bold group-aria-[current=page]:text-mc-white content:gap-2 content:px-2 content:text-center content:text-mc-1 content:text-balance md:content:justify-start md:content:px-3 md:content:py-0 md:content:text-start",
                  )}
                >
                  {option.mostPlayed && (
                    <span
                      aria-hidden
                      className="size-2 shrink-0 bg-mc-gold forced-color-adjust-none"
                    />
                  )}
                  <span className="min-w-0 wrap-break-word">
                    {name(option)}
                  </span>
                  {option.mostPlayed && (
                    <span className="sr-only">
                      {" "}
                      {t(`${markWords(option.mostPlayed)}.mark`)}
                    </span>
                  )}
                </Box>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {/* Hidden from screen readers: each marked tab has the words already. */}
      {marked && desktopTabs && (
        <p
          aria-hidden
          className={cn(
            "mt-2 flex items-center gap-2 text-mc-1 text-mc-gray",
            !phoneTabs && "hidden md:flex",
          )}
        >
          <span className="size-2 shrink-0 bg-mc-gold forced-color-adjust-none" />
          {t(`${markWords(marked)}.line`)}
        </p>
      )}
    </nav>
  );
}

export function GameSwitchers({
  page,
  scope,
}: {
  page: GameFrame;
  scope: GameScope;
}) {
  return (
    <>
      <div className="relative flex flex-wrap items-start gap-x-2 gap-y-4 empty:hidden">
        {page.games.length > 1 && (
          <GameNav
            games={page.games}
            scope={scope}
            current={page.game.key}
            className="shrink-0"
          />
        )}
        {page.modes.length > 1 && <ModeSwitcher page={page} scope={scope} />}
      </div>
      {page.submodes.length > 1 && (
        <ModeSwitcher page={page} scope={scope} kind="submode" />
      )}
      {(page.periods?.length ?? 0) > 1 && (
        <ModeSwitcher page={page} scope={scope} kind="period" />
      )}
    </>
  );
}
