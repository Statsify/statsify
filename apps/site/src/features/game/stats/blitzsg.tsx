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

function Overview({ mode }: { mode: Mode }) {
  const leveled = (blitzsg: BlitzSG) =>
    mode !== "overall" && blitzsg[mode].level > 0;

  return (
    <Sidebar
      selections={
        mode === "overall" && (
          <Selection path="kit" color="§e" format={prettify} />
        )
      }
    >
      <Stat path="coins" color="§6" />
      {mode !== "overall" && (
        <>
          <Stat
            path={`${mode}.level`}
            color={(level, blitzsg) =>
              blitzsg[mode].prestige ? "§6" : (LEVEL_COLORS[level - 1] ?? "§a")
            }
            text={(blitzsg) => {
              const { level, prestige } = blitzsg[mode];
              const shown = prestige
                ? `§6${"✫".repeat(prestige)}`
                : romanNumeral(level);
              return level === 10 ? `§l${shown}` : shown;
            }}
            shown={leveled}
          />
          <Stat path={`${mode}.exp`} color="§b" shown={leveled} />
        </>
      )}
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
  return (
    <MainTable>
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
