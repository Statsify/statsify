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
  UHCModes,
} from "@statsify/schemas";
import { prettify } from "@statsify/util/util";

type UHC = PlayerStats["uhc"];
type Mode = ApiModeFromGameModes<UHCModes>;

const { Stat, Selection } = partsFor<UHC>();

function Overview() {
  const { session } = usePage();
  const Detail = session ? Stat : Selection;
  const details = (
    <>
      <Detail path="title" color="§e" />
      <Detail path="kit" color="§a" format={prettify} />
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
        <Stat path={`${mode}.wins`} color="§e" />
        <Stat path={`${mode}.kills`} color="§a" />
        <Stat path={`${mode}.deaths`} color="§c" />
        <Stat path={`${mode}.kdr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`${mode}.headsEaten`} color="§6" />
        <Stat path={`${mode}.ultimatesCrafted`} color="§b" />
        <Stat path={`${mode}.extraUltimates`} color="§d" />
      </StatRow>
    </MainTable>
  );
}

export const UHC_PAGE: StatsGame<UHC, Mode> = {
  Overview,
  Page,
  level: (uhc) => ({
    key: "score",
    current: uhc.levelFormatted,
    natural: uhc.levelFormatted,
    next: uhc.nextLevelFormatted,
    progression: uhc.progression,
    progress: "stats.progression.score",
  }),
  record: (mode) => mode,
};
