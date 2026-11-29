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
  MegaWallsModes,
  PlayerStats,
} from "@statsify/schemas";
import { formatTime, prettify } from "@statsify/util/util";

type MegaWalls = PlayerStats["megawalls"];
type Mode = ApiModeFromGameModes<MegaWallsModes>;

const { Stat, Selection } = partsFor<MegaWalls>();

function Overview() {
  return (
    <Sidebar
      selections={<Selection path="class" color="§9" format={prettify} />}
    >
      <Stat path="coins" color="§6" />
      <Stat path="mythicFavor" label="stats.mythic-favor" color="§e" />
    </Sidebar>
  );
}

function Page({ mode }: { mode: Mode }) {
  return (
    <MainTable>
      <StatRow>
        <Stat path={`${mode}.wins`} color="§a" />
        <Stat path={`${mode}.losses`} color="§c" />
        <Stat path={`${mode}.wlr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.finalKills`} color="§a" />
        <Stat path={`${mode}.finalDeaths`} color="§c" />
        <Stat path={`${mode}.fkdr`} color="§6" />
        <Stat path={`${mode}.finalAssists`} color="§e" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
        <Stat path={`${mode}.assists`} color="§e" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.playtime`} color="§a" format={formatTime} />
        <Stat path={`${mode}.witherDamage`} color="§c" />
        <Stat path={`${mode}.witherKills`} color="§6" />
        <Stat path={`${mode}.points`} color="§e" />
      </StatRow>
    </MainTable>
  );
}

export const MEGAWALLS_PAGE: StatsGame<MegaWalls, Mode> = {
  Overview,
  Page,
  level: () => null,
  record: (mode) => mode,
};
