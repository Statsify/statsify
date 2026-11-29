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
  SmashHeroesModes,
} from "@statsify/schemas";
import { prettify } from "@statsify/util/util";

type SmashHeroes = PlayerStats["smashheroes"];
type Mode = ApiModeFromGameModes<SmashHeroesModes>;

const { Stat, Selection } = partsFor<SmashHeroes>();

function Overview() {
  const { session } = usePage();

  return (
    <Sidebar
      selections={
        !session && (
          <Selection
            path="kit"
            label="stats.class"
            color="§d"
            format={prettify}
          />
        )
      }
    >
      <Stat path="coins" color="§6" />
      <Stat path="levelFormatted" label="stats.level" color="§b" />
      {session && (
        <Stat path="kit" label="stats.class" color="§d" format={prettify} />
      )}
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
      </StatRow>
    </MainTable>
  );
}

export const SMASH_HEROES_PAGE: StatsGame<SmashHeroes, Mode> = {
  Overview,
  Page,
  level: () => null,
  record: (mode) => mode,
};
