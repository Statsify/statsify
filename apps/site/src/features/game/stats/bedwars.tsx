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
  StatList,
  StatRow,
  type StatsGame,
  StatTable,
  doneColor,
  partsFor,
  useMovedPaths,
  usePage,
  useStatList,
} from "./parts";
import type {
  ApiModeFromGameModes,
  BedWarsModes,
  PlayerStats,
} from "@statsify/schemas";

type BedWars = PlayerStats["bedwars"];
type Mode = ApiModeFromGameModes<BedWarsModes>;
type TableMode = Exclude<Mode, "challenges">;

const { Stat, StatLine } = partsFor<BedWars>();

const hasWallet = ({ slumber }: BedWars) => Boolean(slumber.wallet);

const RESOURCES = [
  ["iron", undefined, "§7"],
  ["gold", undefined, "§6"],
  ["diamond", "stats.diamonds", "§b"],
  ["emerald", "stats.emeralds", "§2"],
] as const;

function Overview({ mode }: { mode: Mode }) {
  const { session } = usePage();

  if (mode === "challenges") {
    return (
      <Sidebar>
        <Stat path="challenges.totalChallenges" color="§6" />
        <Stat path="challenges.uniqueChallenges" color="§e" />
      </Sidebar>
    );
  }

  return (
    <Sidebar>
      <Stat path="tokens" color="§2" />
      {session &&
        RESOURCES.map(([resource, label, color]) => (
          <Stat
            key={resource}
            path={`${mode}.itemsCollected.${resource}`}
            label={label}
            color={color}
          />
        ))}
      <Stat
        path="slumber.tickets"
        label="stats.slumberTickets"
        color="§b"
        of="slumber.wallet"
        ofInSession
        shown={hasWallet}
      />
      <Stat
        path="slumber.totalTickets"
        label="stats.totalSlumberTickets"
        color="§d"
        shown={hasWallet}
      />
    </Sidebar>
  );
}

function Headline({ mode }: { mode: TableMode }) {
  const { session } = usePage();
  const aside = (
    <>
      <StatTable title="game.sections.resources" session={false}>
        <StatRow>
          {RESOURCES.map(([resource, label, color]) => (
            <Stat
              key={resource}
              path={`${mode}.itemsCollected.${resource}`}
              label={label}
              color={color}
            />
          ))}
        </StatRow>
      </StatTable>
      <StatTable title="game.sections.games">
        <StatRow>
          <Stat path={`${mode}.gamesPlayed`} color="§e" />
          {/* Core's winstreak copies Overall's, and the Dreams modes store 0.
           */}
          {mode !== "core" && (
            <Stat
              path={`${mode}.winstreak`}
              color="§a"
              session={false}
              shown={(bedwars) => bedwars[mode].winstreak !== 0}
            />
          )}
        </StatRow>
      </StatTable>
    </>
  );

  return (
    <MainTable aside={aside}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.losses`} color="§c" />
        <Stat path={`${mode}.wlr`} color="§6" />
      </StatRow>
      <StatRow title="game.table.final">
        <Stat path={`${mode}.finalKills`} short="stats.kills" color="§a" />
        <Stat path={`${mode}.finalDeaths`} short="stats.deaths" color="§c" />
        <Stat path={`${mode}.fkdr`} color="§6" />
      </StatRow>
      <StatRow title="game.table.normal">
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.bedsBroken`} color="§a" />
        <Stat path={`${mode}.bedsLost`} color="§c" />
        <Stat path={`${mode}.bblr`} color="§6" />
      </StatRow>
      {session && (
        <StatRow>
          <Stat path="level" label="stats.levelsGained" color="§b" />
          <Stat path="exp" label="stats.expGained" color="§b" />
        </StatRow>
      )}
    </MainTable>
  );
}

function Challenges() {
  const challenges = useMovedPaths(useStatList<BedWars>("challenges"));

  return (
    <StatList>
      {challenges.map((path) => (
        <StatLine key={path} path={path} color={doneColor} />
      ))}
    </StatList>
  );
}

function Page({ mode }: { mode: Mode }) {
  return mode === "challenges" ? <Challenges /> : <Headline mode={mode} />;
}

export const BEDWARS_PAGE: StatsGame<BedWars, Mode> = {
  Overview,
  Page,
  heading: ({ mode }) =>
    mode === "challenges" ? { word: "game.challenges", mode: null } : {},
  level: (bedwars, mode) =>
    mode === "challenges"
      ? null
      : {
          key: "exp",
          current: bedwars.levelFormatted,
          natural: bedwars.naturalLevelFormatted,
          next: bedwars.nextLevelFormatted,
          progression: bedwars.progression,
        },
  record: (mode) => (mode === "challenges" ? "overall" : mode),
};
