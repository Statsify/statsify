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
  SubTables,
  partsFor,
} from "./parts";
import { formatTime, prettify, romanNumeral } from "@statsify/util/util";
import type {
  ApiModeFromGameModes,
  BlitzSGModes,
  PlayerStats,
} from "@statsify/schemas";

type BlitzSG = PlayerStats["blitzsg"];
type Mode = ApiModeFromGameModes<BlitzSGModes>;
type Kit = Exclude<Mode, "overall">;

const { Stat, Selection } = partsFor<BlitzSG>();

const LEVEL_COLORS = [
  "§a",
  "§a",
  "§2",
  "§2",
  "§e",
  "§e",
  "§6",
  "§6",
  "§c",
  "§4",
];

function Overview() {
  return (
    <Sidebar selections={<Selection path="kit" color="§e" format={prettify} />}>
      <Stat path="coins" color="§6" />
    </Sidebar>
  );
}

function TeamTable({ mode, name }: { mode: "solo" | "doubles"; name: string }) {
  return (
    <StatTable name={name}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§e" />
        <Stat path={`${mode}.kills`} color="§a" />
      </StatRow>
    </StatTable>
  );
}

function Overall() {
  return (
    <>
      <MainTable name="§6Overall">
        <StatRow>
          <Stat path="overall.wins" color="§e" />
          <Stat path="overall.kills" color="§a" />
          <Stat path="overall.deaths" color="§c" />
          <Stat path="overall.kdr" color="§6" />
        </StatRow>
      </MainTable>
      <SubTables>
        <TeamTable mode="solo" name="§6Solo" />
        <TeamTable mode="doubles" name="§6Doubles" />
      </SubTables>
    </>
  );
}

function KitTable({ kit }: { kit: Kit }) {
  const leveled = (blitzsg: BlitzSG) => blitzsg[kit].level > 0;
  // Not a component, so MainTable can tell when this table is empty and let
  // the headline take its row.
  const level = (
    <StatTable title="game.sections.kit">
      <StatRow>
        <Stat
          path={`${kit}.level`}
          color={(level, blitzsg) =>
            blitzsg[kit].prestige ? "§6" : (LEVEL_COLORS[level - 1] ?? "§a")
          }
          text={(blitzsg) => {
            const { level, prestige } = blitzsg[kit];
            const shown = prestige
              ? `§6${"✫".repeat(prestige)}`
              : romanNumeral(level);
            return level === 10 ? `§l${shown}` : shown;
          }}
          shown={leveled}
        />
        <Stat path={`${kit}.exp`} color="§b" shown={leveled} />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={level}>
      <StatRow>
        <Stat path={`${kit}.wins`} color="§a" />
        <Stat path={`${kit}.losses`} color="§c" />
        <Stat path={`${kit}.wlr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${kit}.kills`} color="§a" />
        <Stat path={`${kit}.deaths`} color="§c" />
        <Stat path={`${kit}.kdr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${kit}.playtime`} color="§e" format={formatTime} />
        <Stat path={`${kit}.gamesPlayed`} color="§b" />
      </StatRow>
    </MainTable>
  );
}

function Page({ mode }: { mode: Mode }) {
  return mode === "overall" ? <Overall /> : <KitTable kit={mode} />;
}

export const BLITZSG_PAGE: StatsGame<BlitzSG, Mode> = {
  Overview,
  Page,
  level: (blitzsg) => ({
    key: "overall.kills",
    label: "stats.prefix",
    current: blitzsg.naturalPrefix,
    natural: blitzsg.currentPrefix,
    next: blitzsg.nextPrefix,
    progression: blitzsg.progression,
    progress: "stats.progression.kill",
  }),
  record: (mode) => mode,
};
