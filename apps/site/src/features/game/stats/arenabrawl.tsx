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

const { Stat } = partsFor<ArenaBrawl>();

function Overview({ mode }: { mode: Mode }) {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
      <Stat path="keys" label="stats.magicalKeys" color="§b" />
      <Stat path="magicalChests" color="§5" />
      <Stat path="rune" color="§9" format={prettify} />
      {mode !== "overall" && (
        <Stat
          path={`${mode}.winstreak`}
          color="§a"
          session={false}
          shown={(arenabrawl) => arenabrawl[mode].winstreak > 0}
        />
      )}
    </Sidebar>
  );
}

function Page({ mode }: { mode: Mode }) {
  const skills = (
    <StatTable title="game.sections.skills" color="§6" session={false}>
      <StatRow>
        <Stat path="offensive" color="§c" format={prettify} />
        <Stat path="utility" color="§e" format={prettify} />
      </StatRow>
      <StatRow>
        <Stat path="support" color="§a" format={prettify} />
        <Stat path="ultimate" color="§6" format={prettify} />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={skills}>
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
