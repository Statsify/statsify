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
  usePage,
} from "./parts";
import type {
  ApiModeFromGameModes,
  ApiSubModeForMode,
  PlayerStats,
  TNTGamesModes,
} from "@statsify/schemas";
import { formatRecordTime, formatTime, prettify } from "@statsify/util/util";

type TNTGames = PlayerStats["tntgames"];
type Mode = ApiModeFromGameModes<TNTGamesModes>;
type WizardsClass = Exclude<
  ApiSubModeForMode<TNTGamesModes, "wizards">,
  "overall"
>;

const { Stat } = partsFor<TNTGames>();

function Overview({ mode }: { mode: Mode }) {
  const { submode } = usePage();

  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="wins" label="stats.overallWins" color="§e" />
      {mode === "tntTag" && <Stat path="tntTag.powerups" color="§d" />}
      {mode === "wizards" && submode === "overall" && (
        <>
          <Stat path="wizards.class" color="§2" format={prettify} />
          <Stat path="wizards.powerOrbs" color="§a" />
        </>
      )}
    </Sidebar>
  );
}

function Overall() {
  const { session } = usePage();

  return (
    <SubTables>
      <StatTable name="§6TNT Run">
        <StatRow>
          <Stat path="tntRun.wins" color="§a" />
          {session && <Stat path="tntRun.losses" color="§c" />}
          <Stat path="tntRun.wlr" color={session ? "§6" : "§c"} />
          <Stat
            path="tntRun.record"
            label="stats.bestTime"
            color="§6"
            format={formatRecordTime}
            unset
            session={false}
          />
        </StatRow>
      </StatTable>
      <StatTable name="§6PVP Run">
        <StatRow>
          <Stat path="pvpRun.wins" color="§a" />
          <Stat path="pvpRun.kills" color="§c" />
          <Stat path="pvpRun.kdr" color="§6" />
        </StatRow>
      </StatTable>
      <StatTable name="§6Bow Spleef">
        <StatRow>
          <Stat path="bowSpleef.wins" color="§a" />
          <Stat path="bowSpleef.hits" label="stats.shotsFired" color="§c" />
          <Stat path="bowSpleef.wlr" color="§6" />
        </StatRow>
      </StatTable>
      <StatTable name="§6TNT Tag">
        <StatRow>
          <Stat path="tntTag.wins" color="§a" />
          <Stat path="tntTag.kills" color="§c" />
          <Stat path="tntTag.tags" color="§6" />
        </StatRow>
      </StatTable>
      <StatTable name="§6Wizards">
        <StatRow>
          <Stat path="wizards.wins" color="§a" />
          <Stat path="wizards.kills" color="§c" />
          <Stat path="wizards.kdr" color="§6" />
        </StatRow>
      </StatTable>
    </SubTables>
  );
}

function TNTRun() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="tntRun.wins" color="§a" />
        <Stat path="tntRun.losses" color="§c" />
        <Stat path="tntRun.wlr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="tntRun.potionsSplashed" color="§5" />
        <Stat path="tntRun.blocksRan" color="§b" />
        <Stat
          path="tntRun.record"
          label="stats.bestTime"
          color="§e"
          format={formatRecordTime}
          unset
          session={false}
        />
      </StatRow>
    </MainTable>
  );
}

function PVPRun() {
  const { session } = usePage();

  return (
    <MainTable>
      <StatRow>
        <Stat path="pvpRun.kills" color="§a" />
        <Stat path="pvpRun.deaths" color="§c" />
        <Stat path="pvpRun.kdr" color="§6" />
        {session && <Stat path="pvpRun.wins" color="§e" />}
      </StatRow>
      {!session && (
        <StatRow>
          <Stat path="pvpRun.wins" color="§a" />
          <Stat
            path="pvpRun.record"
            label="stats.bestTime"
            color="§e"
            format={formatRecordTime}
            unset
          />
        </StatRow>
      )}
    </MainTable>
  );
}

function BowSpleef() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="bowSpleef.wins" color="§a" />
        <Stat path="bowSpleef.losses" color="§c" />
        <Stat path="bowSpleef.wlr" color="§6" />
        <Stat path="bowSpleef.hits" label="stats.shotsFired" color="§e" />
      </StatRow>
    </MainTable>
  );
}

function TNTTag() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="tntTag.kills" color="§a" />
        <Stat path="tntTag.deaths" color="§c" />
        <Stat path="tntTag.kdr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="tntTag.wins" color="§a" />
        <Stat path="tntTag.tags" color="§e" />
      </StatRow>
    </MainTable>
  );
}

function Wizards() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="wizards.kills" color="§a" />
        <Stat path="wizards.deaths" color="§c" />
        <Stat path="wizards.kdr" color="§6" />
        <Stat path="wizards.assists" color="§e" />
      </StatRow>
      <StatRow>
        <Stat path="wizards.wins" color="§a" />
        <Stat path="wizards.points" color="§5" />
        <Stat path="wizards.airTime" color="§b" format={formatTime} />
      </StatRow>
    </MainTable>
  );
}

function WizardsClassTable({ wizard }: { wizard: WizardsClass }) {
  return (
    <MainTable>
      <StatRow>
        <Stat path={`wizards.${wizard}.kills`} color="§a" />
        <Stat path={`wizards.${wizard}.deaths`} color="§c" />
        <Stat path={`wizards.${wizard}.kdr`} color="§6" />
        <Stat path={`wizards.${wizard}.assists`} color="§e" />
      </StatRow>
    </MainTable>
  );
}

function Page({ mode, submode }: { mode: Mode; submode: string | null }) {
  switch (mode) {
    case "overall":
      return <Overall />;
    case "tntRun":
      return <TNTRun />;
    case "pvpRun":
      return <PVPRun />;
    case "bowSpleef":
      return <BowSpleef />;
    case "tntTag":
      return <TNTTag />;
    case "wizards":
      return submode === "overall" ? (
        <Wizards />
      ) : (
        <WizardsClassTable wizard={submode as WizardsClass} />
      );
  }
}

export const TNT_GAMES_PAGE: StatsGame<TNTGames, Mode> = {
  Overview,
  Page,
  level: (tntgames, mode) =>
    mode === "overall"
      ? null
      : {
          key: `${mode}.wins`,
          label: "stats.prefix",
          current: tntgames[mode].naturalPrefix,
          natural: tntgames[mode].currentPrefix,
          next: tntgames[mode].nextPrefix,
          progression: tntgames[mode].progression,
          progress: "stats.progression.win",
        },
  record: (mode) => (mode === "overall" ? "" : mode),
};
