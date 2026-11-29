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
  usePage,
} from "./parts";
import type {
  ApiModeFromGameModes,
  PitModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatTime } from "@statsify/util/util";

type Pit = PlayerStats["pit"];
type Mode = ApiModeFromGameModes<PitModes>;

const { Stat } = partsFor<Pit>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="gold" color="§6" glossary="pitGold" />
      <Stat path="goldEarned" color="§6" />
      <Stat path="contractsCompleted" label="stats.contracts" color="§a" />
      <Stat path="renown" color="§e" />
      <Stat path="lifetimeRenown" color="§b" />
      <Stat path="bounty" color="§6" />
      <Stat path="blocksPlaced" color="§9" />
    </Sidebar>
  );
}

function Aside() {
  return (
    <>
      <StatTable title="stats.mysticsEnchanted">
        <StatRow>
          <Stat
            path="tier1MysticsEnchanted"
            label="stats.tier"
            params={{ tier: "I" }}
            color="§a"
          />
          <Stat
            path="tier2MysticsEnchanted"
            label="stats.tier"
            params={{ tier: "II" }}
            color="§e"
          />
          <Stat
            path="tier3MysticsEnchanted"
            label="stats.tier"
            params={{ tier: "III" }}
            color="§c"
          />
          <Stat
            path="totalMysticsEnchanted"
            label="stats.total"
            color="§6"
            glossary="mysticsEnchanted"
          />
        </StatRow>
      </StatTable>
      <StatTable title="game.sections.more">
        <StatRow>
          <Stat path="joins" color="§e" />
          <Stat path="ragePotatoesEaten" color="§a" />
          <Stat path="goldIngotsGathered" color="§6" />
          <Stat path="vampireHealing" color="§a" />
        </StatRow>
      </StatTable>
    </>
  );
}

function Page() {
  const { session } = usePage();

  return (
    <MainTable aside={<Aside />}>
      <StatRow>
        <Stat path="kills" color="§a" />
        <Stat path="deaths" color="§c" />
        <Stat path="kdr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="highestStreak" color="§d" session={false} />
        <Stat path="playtime" color="§b" format={formatTime} />
        <Stat path="assists" color="§e" />
      </StatRow>
      {session && (
        <StatRow>
          <Stat path="trueLevel" label="stats.levelsGained" color="§b" />
          <Stat path="exp" label="stats.expGained" color="§b" />
        </StatRow>
      )}
    </MainTable>
  );
}

export const PIT_PAGE: StatsGame<Pit, Mode> = {
  Overview,
  Page,
  sessionProgression: true,
  level: (pit) => ({
    key: "exp",
    current: pit.levelFormatted,
    natural: pit.levelFormatted,
    next: pit.nextLevelFormatted,
    progression: pit.progression,
  }),
  record: () => null,
};
