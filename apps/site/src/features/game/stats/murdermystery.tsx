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
  MurderMysteryModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatRecordTime } from "@statsify/util/util";

type MurderMystery = PlayerStats["murdermystery"];
type Mode = ApiModeFromGameModes<MurderMysteryModes>;
type StandardMode = Exclude<Mode, "assassins" | "infection">;

const { Stat, Selection } = partsFor<MurderMystery>();

function Overview() {
  return (
    <Sidebar selections={<Selection path="prefix" color="§7" />}>
      <Stat path="tokens" color="§2" />
    </Sidebar>
  );
}

function Games({ mode }: { mode: Mode }) {
  return (
    <StatTable title="game.sections.games">
      <StatRow>
        <Stat path={`${mode}.gamesPlayed`} color="§b" />
        <Stat path={`${mode}.goldPickedUp`} color="§6" />
      </StatRow>
    </StatTable>
  );
}

function Standard({ mode }: { mode: StandardMode }) {
  return (
    <MainTable aside={<Games mode={mode} />}>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.murdererWins`} color="§c" />
        <Stat path={`${mode}.detectiveWins`} color="§b" />
        {mode === "overall" && <Stat path="overall.heroWins" color="§e" />}
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
        <Stat path={`${mode}.killsAsMurderer`} color="§4" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.thrownKnifeKills`} color="§a" />
        <Stat path={`${mode}.trapKills`} color="§c" />
        <Stat path={`${mode}.heroKills`} color="§e" />
        <Stat path={`${mode}.bowKills`} color="§6" />
        <Stat path={`${mode}.suicides`} color="§4" />
      </StatRow>
      {mode !== "overall" && (
        <StatRow>
          <Stat
            path={`${mode}.fastestMurdererWin`}
            color="§c"
            format={formatRecordTime}
            unset
            session={false}
          />
          <Stat
            path={`${mode}.fastestDetectiveWin`}
            color="§b"
            format={formatRecordTime}
            unset
            session={false}
          />
        </StatRow>
      )}
    </MainTable>
  );
}

function Assassins() {
  return (
    <MainTable
      aside={
        <>
          <Games mode="assassins" />
          <StatTable title="game.sections.more">
            <StatRow>
              <Stat path="assassins.knifeKills" color="§a" />
            </StatRow>
          </StatTable>
        </>
      }
    >
      <StatRow>
        <Stat path="assassins.wins" color="§e" />
        <Stat path="assassins.kills" color="§a" />
        <Stat path="assassins.deaths" color="§c" />
        <Stat path="assassins.kdr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="assassins.thrownKnifeKills" color="§a" />
        <Stat path="assassins.trapKills" color="§c" />
        <Stat path="assassins.bowKills" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function Infection() {
  return (
    <MainTable
      aside={
        <>
          <Games mode="infection" />
          <StatTable title="game.sections.more">
            <StatRow>
              <Stat path="infection.kills" color="§a" />
              <Stat path="infection.deaths" color="§c" />
              <Stat path="infection.kdr" color="§6" />
              <Stat path="infection.bowKills" color="§6" />
            </StatRow>
          </StatTable>
        </>
      }
    >
      <StatRow>
        <Stat path="infection.wins" color="§a" />
        <Stat path="infection.lastAliveGames" color="§b" session={false} />
      </StatRow>
      <StatRow>
        <Stat path="infection.killsAsInfected" color="§2" />
        <Stat path="infection.killsAsSurvivor" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="infection.alphaWins" color="§c" />
        <Stat path="infection.killsAsAlpha" color="§4" />
      </StatRow>
    </MainTable>
  );
}

function Page({ mode }: { mode: Mode }) {
  if (mode === "assassins") return <Assassins />;
  if (mode === "infection") return <Infection />;
  return <Standard mode={mode} />;
}

export const MURDER_MYSTERY_PAGE: StatsGame<MurderMystery, Mode> = {
  Overview,
  Page,
  // The knife's name stands in for a level, so its bar has none at either end.
  level: ({ knife }) => ({
    key: "knife.name",
    label: "stats.knife",
    current: `§a${knife.name}`,
    natural: "",
    next: "",
    progression: knife.progression,
    maxedWord: "prestiged",
    colors: { current: "§e", slash: "§7", max: "§d", maxed: "§d" },
  }),
  record: (mode) => mode,
};
