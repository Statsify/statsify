/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { MainTable, Sidebar, StatRow, type StatsGame, partsFor } from "./parts";
import type {
  ApiModeFromGameModes,
  PlayerStats,
  WallsModes,
} from "@statsify/schemas";

type Walls = PlayerStats["walls"];
type Mode = ApiModeFromGameModes<WallsModes>;

const { Stat } = partsFor<Walls>();

function Overview() {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="tokens" color="§e" />
    </Sidebar>
  );
}

function Page() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="wins" color="§a" />
        <Stat path="losses" color="§c" />
        <Stat path="wlr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="kills" color="§a" />
        <Stat path="deaths" color="§c" />
        <Stat path="kdr" color="§6" />
        <Stat path="assists" color="§e" />
      </StatRow>
    </MainTable>
  );
}

export const WALLS_PAGE: StatsGame<Walls, Mode> = {
  Overview,
  Page,
  level: (walls) => ({
    key: "wins",
    label: "stats.prefix",
    current: walls.naturalPrefix,
    natural: walls.currentPrefix,
    next: walls.nextPrefix,
    progression: walls.progression,
    progress: "stats.progression.win",
  }),
  record: () => "",
};
