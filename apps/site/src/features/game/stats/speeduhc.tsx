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
  partsFor,
  usePage,
} from "./parts";
import type {
  ApiModeFromGameModes,
  PlayerStats,
  SpeedUHCModes,
} from "@statsify/schemas";
import { prettify } from "@statsify/util/util";

type SpeedUHC = PlayerStats["speeduhc"];
type Mode = ApiModeFromGameModes<SpeedUHCModes>;

const { Stat, Selection } = partsFor<SpeedUHC>();

function Overview() {
  const { session } = usePage();
  const Detail = session ? Stat : Selection;
  const details = (
    <>
      <Detail path="title" color="§e" />
      <Detail
        path="activeMastery"
        label="stats.mastery"
        color="§a"
        format={prettify}
      />
    </>
  );

  return (
    <Sidebar selections={!session && details}>
      <Stat path="coins" color="§6" />
      <Stat path="score" color="§b" />
      {session && details}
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
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
        {(mode === "overall" || mode === "solo" || mode === "teams") && (
          <Stat path={`${mode}.assists`} color="§e" />
        )}
      </StatRow>
    </MainTable>
  );
}

export const SPEED_UHC_PAGE: StatsGame<SpeedUHC, Mode> = {
  Overview,
  Page,
  level: (speeduhc) => ({
    key: "score",
    current: speeduhc.levelFormatted,
    natural: speeduhc.levelFormatted,
    next: speeduhc.nextLevelFormatted,
    progression: speeduhc.progression,
    progress: "stats.progression.score",
  }),
  record: (mode) => mode,
};
