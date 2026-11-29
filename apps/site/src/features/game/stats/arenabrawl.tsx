/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  MainTable,
  Sidebar,
  StatRow,
  type StatsGame,
  StatTable,
  partsFor,
} from "./parts";
import type {
  ApiModeFromGameModes,
  ArenaBrawlModes,
  PlayerStats,
} from "@statsify/schemas";
import { prettify } from "@statsify/util/util";

type ArenaBrawl = PlayerStats["arenabrawl"];
type Mode = ApiModeFromGameModes<ArenaBrawlModes>;

const { Stat, Selection } = partsFor<ArenaBrawl>();

function Overview() {
  return (
    <Sidebar
      selections={
        <>
          <Selection path="rune" color="§9" format={prettify} />
          <Selection
            path="offensive"
            color="§c"
            format={prettify}
            session={false}
          />
          <Selection
            path="utility"
            color="§e"
            format={prettify}
            session={false}
          />
          <Selection
            path="support"
            color="§a"
            format={prettify}
            session={false}
          />
          <Selection
            path="ultimate"
            color="§6"
            format={prettify}
            session={false}
          />
        </>
      }
    >
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="keys" label="stats.magicalKeys" color="§b" />
      <Stat path="magicalChests" color="§5" />
    </Sidebar>
  );
}

function Page({ mode }: { mode: Mode }) {
  // Not a component, so MainTable can tell when this table is empty and let
  // the headline take its row.
  const games = mode !== "overall" && (
    <StatTable title="game.sections.games">
      <StatRow>
        <Stat
          path={`${mode}.winstreak`}
          color="§a"
          session={false}
          shown={(arenabrawl) => arenabrawl[mode].winstreak !== 0}
        />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={games}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.losses`} color="§c" />
        <Stat path={`${mode}.wlr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
    </MainTable>
  );
}

export const ARENA_BRAWL_PAGE: StatsGame<ArenaBrawl, Mode> = {
  Overview,
  Page,
  level: (arenabrawl) => ({
    key: "overall.wins",
    label: "stats.prefix",
    current: arenabrawl.naturalPrefix,
    natural: arenabrawl.currentPrefix,
    next: arenabrawl.nextPrefix,
    progression: arenabrawl.progression,
    progress: "stats.progression.win",
  }),
  record: (mode) => mode,
};
