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
  SubTables,
  doneColor,
  partsFor,
  raceTime,
  useMovedPaths,
  usePage,
  useStatList,
} from "./parts";
import type { ApiModeFromGameModes, BedWarsModes, PlayerStats } from "@statsify/schemas";

type BedWars = PlayerStats["bedwars"];
type Mode = ApiModeFromGameModes<BedWarsModes>;
type TableMode = Exclude<Mode, "challenges" | "practice">;

const { Stat, StatLine } = partsFor<BedWars>();

const PRACTICE_MODES = ["bridging", "fireballJumping", "mlg", "pearlClutching"] as const;

const BRIDGING_RECORDS = [
  ["straightShort", "straightMedium", "straightLong"],
  ["diagonalShort", "diagonalMedium", "diagonalLong"],
] as const;

const hasWallet = ({ slumber }: BedWars) => Boolean(slumber.wallet);

function Overview({ mode }: { mode: Mode }) {
  if (mode === "challenges") {
    return (
      <Sidebar>
        <Stat path="challenges.totalChallenges" color="§6" />
        <Stat path="challenges.uniqueChallenges" color="§e" />
      </Sidebar>
    );
  }

  if (mode === "practice") {
    return (
      <Sidebar>
        <Stat path="practice.overall.successes" color="§a" />
        <Stat path="practice.overall.fails" color="§c" />
        <Stat path="practice.overall.successRate" color="§6" suffix="%" />
        <Stat path="practice.blocksPlaced" color="§e" />
      </Sidebar>
    );
  }

  return (
    <Sidebar>
      <Stat path="tokens" color="§2" />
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

function Aside({ mode }: { mode: TableMode }) {
  return (
    <>
      <StatTable title="game.sections.resources">
        <StatRow>
          <Stat path={`${mode}.itemsCollected.iron`} color="§7" />
          <Stat path={`${mode}.itemsCollected.gold`} color="§6" />
          <Stat path={`${mode}.itemsCollected.diamond`} label="stats.diamonds" color="§b" />
          <Stat path={`${mode}.itemsCollected.emerald`} label="stats.emeralds" color="§2" />
        </StatRow>
      </StatTable>
      <StatTable title="game.sections.games">
        <StatRow>
          <Stat path={`${mode}.gamesPlayed`} color="§e" />
          {/* Core's winstreak copies Overall's, and the Dreams modes
              store 0. */}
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
}

function Headline({ mode }: { mode: TableMode }) {
  const { session } = usePage();

  return (
    <MainTable aside={<Aside mode={mode} />}>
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

function PracticeTable({ mode }: { mode: (typeof PRACTICE_MODES)[number] }) {
  return (
    <StatTable title={`stats.${mode}`} color="§6">
      <StatRow>
        <Stat path={`practice.${mode}.successes`} color="§a" />
        <Stat path={`practice.${mode}.fails`} color="§c" />
        <Stat path={`practice.${mode}.successRate`} color="§6" suffix="%" />
      </StatRow>
    </StatTable>
  );
}

function Practice() {
  return (
    <>
      <SubTables>
        {PRACTICE_MODES.map((mode) => (
          <PracticeTable key={mode} mode={mode} />
        ))}
      </SubTables>
      <StatTable title="stats.bridgingRecords" color="§6" session={false}>
        {BRIDGING_RECORDS.map((row) => (
          <StatRow key={row[0]}>
            {row.map((record) => (
              <Stat
                key={record}
                path={`practice.bridgingRecords.${record}`}
                color={record.startsWith("straight") ? "§e" : "§d"}
                format={raceTime}
                unset
              />
            ))}
          </StatRow>
        ))}
      </StatTable>
    </>
  );
}

function Page({ mode }: { mode: Mode }) {
  if (mode === "challenges") return <Challenges />;
  if (mode === "practice") return <Practice />;
  return <Headline mode={mode} />;
}

export const BEDWARS_PAGE: StatsGame<BedWars, Mode> = {
  Overview,
  Page,
  sessionProgression: true,
  heading: ({ mode }) => (mode === "challenges" ? { word: "game.challenges", mode: null } : {}),
  level: (bedwars, mode) =>
    mode === "challenges" || mode === "practice"
      ? null
      : {
          key: "exp",
          current: bedwars.levelFormatted,
          natural: bedwars.naturalLevelFormatted,
          next: bedwars.nextLevelFormatted,
          progression: bedwars.progression,
        },
  record: (mode) => (mode === "challenges" || mode === "practice" ? "overall" : mode),
};
