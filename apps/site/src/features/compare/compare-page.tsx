/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, CELL, HEADING_BOX, StatBox } from "~/components/ui/box";
import { Difference } from "~/components/ui/stat";
import { Hint } from "~/components/ui/hint";
import { Link } from "@tanstack/react-router";
import { MinecraftText, colorOf } from "~/components/ui/minecraft-text";
import { GameSwitchers } from "~/features/game/mode-switcher";
import { PageBackground, backgroundFor } from "~/components/ui/background";
import { StatLabel, StatValue, useStatLabel } from "~/features/game/stat-panel";
import { SkinHead } from "~/components/ui/skin";
import { type GameFrame, type GameScope, type Heading, gameLink, headingText, pageSearch } from "~/features/game/game-data";
import { cn } from "~/lib/util";
import { useTranslation } from "react-i18next";
import type { StatCell as Stat } from "@statsify/contract";
import { type CSSProperties, type ReactNode, createContext } from "react";

/** A switcher's modes without the marks: the mode one player played most says nothing about the other. */
const unmarked = (options: GameFrame["modes"]) => options.map(({ key, name }) => ({ key, name }));

/** How far a value is above the other's: 0 for text, a hidden value, or one that isn't higher. */
const lead = (cell: Stat, other: Stat) =>
  typeof cell.value === "number" && typeof other.value === "number" && !cell.hidden && !other.hidden ? Math.max(cell.value - other.value, 0) : 0;

/**
 * Two players' pages of one game, each table as a leaderboard's rows, one per player. The nametags link to each player's
 * own page of the game; the game nav and mode switcher keep to the comparison. The tables are `children`.
 */
export function CompareShell({
  a,
  b,
  heading,
  levels,
  children,
}: {
  a: GameFrame;
  b: GameFrame;
  heading: Heading;
  levels: [string | undefined, string | undefined];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const scope: GameScope = { kind: "compare", a: a.username, b: b.username };
  const games = a.games.map((game) => ({ ...game, played: game.played || b.games.some(({ key, played }) => played && key === game.key) }));
  const page = { ...a, games, modes: unmarked(a.modes), submodes: unmarked(a.submodes) };

  return (
    <div className="relative grow">
      <PageBackground background={backgroundFor(a.game.key)} viewport mask="linear-gradient(rgb(255 255 255) 30%, rgb(0 0 0 / 0) 95%)" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]", BOX_GAP)}>
          <CompareNametag page={a} level={levels[0]} headEnd />
          {/* The heading says it to screen readers; its box's margin keeps it between the two boxes' faces. */}
          <span aria-hidden className="me-2 mb-2 self-center text-mc-2 text-mc-gray">{t("compare.vs")}</span>
          <CompareNametag page={b} level={levels[1]} />
          <Box as="h1" className={cn(HEADING_BOX, "content:text-mc-2")}>
            <span className="sr-only">{t("compare.versus", { a: a.username, b: b.username })} · </span>
            <MinecraftText>{headingText({ game: a.game, heading }, (key) => t(key))}</MinecraftText>
          </Box>
        </div>
        <GameSwitchers page={page} scope={scope} />
        {children}
      </div>
    </div>
  );
}

/**
 * A player's head, name and level in the game, the head toward the other player's; the name links to their own page of
 * it, in the mode shown.
 */
function CompareNametag({ page, level, headEnd = false }: { page: GameFrame; level?: string; headEnd?: boolean }) {
  return (
    <Box className={cn("content:flex content:items-center content:gap-3 sm:content:gap-4", headEnd && "content:flex-row-reverse content:text-end")}>
      <SkinHead uuid={page.uuid} className="size-8 shrink-0 sm:size-16" />
      <div className="flex min-w-0 flex-col gap-1">
        <Link {...gameLink({ kind: "player", name: page.username }, page.game.key)} search={pageSearch(page)} className="wrap-break-word text-mc-1.5 hover:underline sm:text-mc-2">
          <MinecraftText>{page.displayName}</MinecraftText>
        </Link>
        {level && <MinecraftText className="text-mc-1.5 sm:text-mc-2">{level}</MinecraftText>}
      </div>
    </Box>
  );
}

export function PlayerRowName({ page }: { page: GameFrame }) {
  return (
    <>
      <SkinHead uuid={page.uuid} size={24} className="shrink-0" />
      <h3 className="min-w-0 wrap-anywhere text-mc-1.5"><MinecraftText>{page.displayName}</MinecraftText></h3>
    </>
  );
}

/** What starts each side's row: the player's name, in the first page's order. */
type Sides = [ReactNode, ReactNode];

// Two columns at `md`, as three would leave cells narrower than a phone's. A subgrid on the table's rows, so a stat
// and the other side's keep one row however either wraps.
const SIDE_GRID = cn(
  "grid grid-cols-1 grid-rows-subgrid row-span-(--rows)",
  "md:grid-cols-[repeat(var(--cols-md),minmax(0,1fr))] md:row-span-(--rows-md)",
  "lg:grid-cols-[repeat(var(--cols-lg),minmax(0,1fr))] lg:row-span-(--rows-lg)",
  BOX_GAP
);

function sideGrid(count: number): CSSProperties {
  const half = Math.ceil(count / 2);
  const md = Math.min(half, 2);
  const lg = Math.min(half, 3);
  const rows = (columns: number) => 1 + Math.ceil(count / columns);
  return { "--cols-md": md, "--cols-lg": lg, "--rows": rows(1), "--rows-md": rows(md), "--rows-lg": rows(lg) } as CSSProperties;
}

export const CompareSide = createContext<0 | 1>(0);

/**
 * A table of a comparison: its heading, when it has one, across both sides, then the sides next to each other, each its
 * name and its `count` stats, which each side draws from `children`, so a stat sits next to the same stat of the other.
 */
export function CompareSides({ title, count, sides, children }: { title?: ReactNode; count: number; sides: Sides; children: ReactNode }) {
  const grid = sideGrid(count);

  return (
    <section className={cn("flex flex-col", BOX_GAP)}>
      {title && <Box className={HEADING_BOX}><h2 className="text-mc-1.5 font-bold">{title}</h2></Box>}
      <div className={cn("grid grid-cols-2", BOX_GAP)}>
        {sides.map((side, index) => (
          <div key={index} className={SIDE_GRID} style={grid}>
            <Box className={cn(CELL, "col-span-full content:gap-2 content:px-2")}>{side}</Box>
            <CompareSide value={index === 0 ? 0 : 1}>{children}</CompareSide>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A stat's label over its value, the higher with how far it leads, in gray: higher isn't always better. */
export function CompareStat({ cell, other }: { cell: Stat; other: Stat }) {
  const label = useStatLabel(cell);
  const { className, style } = colorOf(cell.color);
  const by = lead(cell, other);

  return (
    <StatBox>
      <div className="flex min-w-0 grow flex-col items-center justify-end gap-1 text-center">
        <dt className={cn("max-w-full text-mc-1.5 text-balance wrap-break-word", className)} style={style}>
          <Hint full={label.full}><StatLabel cell={cell} /></Hint>
        </dt>
        <dd className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2 text-mc-1.5 lg:text-mc-2">
          <span className="mc-crisp min-w-0 wrap-break-word"><StatValue cell={cell} /></span>
          {by > 0 && <Difference value={by} suffix={cell.suffix} className="ms-0 whitespace-nowrap text-mc-gray" />}
        </dd>
      </div>
    </StatBox>
  );
}
