/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, HEADING_BOX } from "~/components/ui/box";
import { CompareSection } from "./compare-section";
import { Link } from "@tanstack/react-router";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { GameSwitchers } from "~/features/game/mode-switcher";
import { PageBackground, backgroundFor } from "~/components/ui/background";
import { SectionTitle } from "~/features/game/stat-panel";
import { SkinHead } from "~/components/ui/skin";
import { type GameScope, gameLink, headingText, pageSearch } from "~/features/game/game-data";
import { comparePairs } from "./compare-data";
import { cn } from "~/lib/util";
import { useTranslation } from "react-i18next";
import type { GamePage } from "@statsify/contract";
import type { ReactNode } from "react";

/** A switcher's modes without the marks: the mode one player played most says nothing about the other. */
const unmarked = (options: GamePage["modes"]) => options.map(({ key, name }) => ({ key, name }));

/**
 * Two players' pages of one game, each table as a leaderboard's rows, one per player. The nametags link to each player's
 * own page of the game; the game nav and mode switcher keep to the comparison.
 */
export function CompareView({ a, b }: { a: GamePage; b: GamePage }) {
  const { t } = useTranslation();
  const scope: GameScope = { kind: "compare", a: a.username, b: b.username };
  const games = a.games.map((game) => ({ ...game, played: game.played || b.games.some(({ key, played }) => played && key === game.key) }));
  const page = { ...a, games, modes: unmarked(a.modes), submodes: unmarked(a.submodes) };
  const sides: [ReactNode, ReactNode] = [<PlayerRowName key="a" page={a} />, <PlayerRowName key="b" page={b} />];

  return (
    <div className="relative grow">
      <PageBackground background={backgroundFor(a.game.key)} />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]", BOX_GAP)}>
          <CompareNametag page={a} headEnd />
          {/* The heading says it to screen readers; its box's margin keeps it between the two boxes' faces. */}
          <span aria-hidden className="me-2 mb-2 self-center text-mc-2 text-mc-gray">{t("compare.vs")}</span>
          <CompareNametag page={b} />
          <Box as="h1" className={cn(HEADING_BOX, "content:text-mc-2")}>
            <span className="sr-only">{t("compare.versus", { a: a.username, b: b.username })} · </span>
            <MinecraftText>{headingText(a, (key) => t(key))}</MinecraftText>
          </Box>
        </div>
        <GameSwitchers page={page} scope={scope} />
        {comparePairs(a, b).map(({ section, pairs }, index) => (
          <CompareSection
            key={section?.title ?? section?.name ?? index}
            title={section && (section.title !== null || section.name) && <SectionTitle section={section} />}
            pairs={pairs}
            sides={sides}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A player's head, name and level in the game, the head toward the other player's; the name links to their own page of
 * it, in the mode shown.
 */
function CompareNametag({ page, headEnd = false }: { page: GamePage; headEnd?: boolean }) {
  return (
    <Box className={cn("content:flex content:items-center content:gap-3 sm:content:gap-4", headEnd && "content:flex-row-reverse content:text-end")}>
      <SkinHead uuid={page.uuid} className="size-8 shrink-0 sm:size-16" />
      <div className="flex min-w-0 flex-col gap-1">
        <Link {...gameLink({ kind: "player", name: page.username }, page.game.key)} search={pageSearch(page)} className="wrap-break-word text-mc-1.5 hover:underline sm:text-mc-2">
          <MinecraftText>{page.displayName}</MinecraftText>
        </Link>
        {page.level && <MinecraftText className="text-mc-1.5 sm:text-mc-2">{page.level.current}</MinecraftText>}
      </div>
    </Box>
  );
}

function PlayerRowName({ page }: { page: GamePage }) {
  return (
    <>
      <SkinHead uuid={page.uuid} size={24} className="shrink-0" />
      <h3 className="min-w-0 wrap-anywhere text-mc-1.5"><MinecraftText>{page.displayName}</MinecraftText></h3>
    </>
  );
}
