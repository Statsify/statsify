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
  WoolGamesModes,
} from "@statsify/schemas";
import { formatTime, prettify } from "@statsify/util/util";
import type { ReactNode } from "react";

type WoolGames = PlayerStats["woolgames"];
type Mode = ApiModeFromGameModes<WoolGamesModes>;
type WoolWarsSubmode = ApiSubModeForMode<WoolGamesModes, "woolwars">;

const { Stat } = partsFor<WoolGames>();

function Overview({ mode }: { mode: Mode }) {
  const submode = usePage().submode as WoolWarsSubmode;

  return (
    <Sidebar>
      <Stat path="coins" label="stats.wool" color="§6" />
      <Stat path="layers" color="§a" of={100} />
      <Stat path="playtime" color="§d" format={formatTime} />
      <Stat path="wins" label="stats.overallWins" color="§a" />
      {mode === "woolwars" && (
        <>
          <Stat path={`woolwars.${submode}.woolPlaced`} color="§e" />
          <Stat path={`woolwars.${submode}.blocksBroken`} color="§c" />
          <Stat path={`woolwars.${submode}.powerups`} color="§b" />
        </>
      )}
      {mode === "sheepwars" && (
        <>
          <Stat path="sheepwars.magicWool" color="§5" />
          <Stat path="sheepwars.sheepThrown" color="§c" />
          <Stat path="sheepwars.sheepKilled" color="§4" />
        </>
      )}
      {mode === "captureTheWool" && (
        <>
          <Stat path="captureTheWool.goldEarned" color="§6" />
          <Stat path="captureTheWool.goldSpent" color="§6" />
        </>
      )}
    </Sidebar>
  );
}

function WoolWars({
  submode,
  children,
}: {
  submode: WoolWarsSubmode;
  children: ReactNode;
}) {
  const gameplay = submode === "overall" && (
    <StatTable title="game.sections.gameplay">
      <StatRow>
        <Stat path="woolwars.overall.gamesPlayed" color="§e" />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={gameplay}>
      {submode === "overall" && (
        <StatRow>
          <Stat path="woolwars.overall.wins" color="§a" />
          <Stat path="woolwars.overall.losses" color="§c" />
          <Stat path="woolwars.overall.wlr" color="§6" />
        </StatRow>
      )}
      <StatRow>
        <Stat path={`woolwars.${submode}.kills`} color="§a" />
        <Stat path={`woolwars.${submode}.deaths`} color="§c" />
        <Stat path={`woolwars.${submode}.kdr`} color="§6" />
        <Stat path={`woolwars.${submode}.assists`} color="§e" />
      </StatRow>
      {children}
    </MainTable>
  );
}

function SheepWars({ children }: { children: ReactNode }) {
  const kills = (
    <StatTable title="game.sections.kills">
      <StatRow>
        <Stat path="sheepwars.explosiveKills" color="§a" />
        <Stat path="sheepwars.voidKills" color="§a" />
        <Stat path="sheepwars.bowKills" color="§a" />
        <Stat path="sheepwars.meleeKills" color="§a" />
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={kills}>
      <StatRow>
        <Stat path="sheepwars.wins" color="§a" />
        <Stat path="sheepwars.losses" color="§c" />
        <Stat path="sheepwars.wlr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="sheepwars.kills" color="§a" />
        <Stat path="sheepwars.deaths" color="§c" />
        <Stat path="sheepwars.kdr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="sheepwars.gamesPlayed" color="§e" />
        <Stat path="sheepwars.kit" color="§b" format={prettify} />
      </StatRow>
      {children}
    </MainTable>
  );
}

function WoolHolderTable({
  title,
  kills,
  deaths,
}: {
  title: string;
  kills: "killsOnWoolHolder" | "killsAsWoolHolder";
  deaths: "deathsToWoolHolder" | "deathsAsWoolHolder";
}) {
  return (
    <StatTable title={title} color="§6">
      <StatRow>
        <Stat path={`captureTheWool.${kills}`} label="stats.kills" color="§a" />
        <Stat
          path={`captureTheWool.${deaths}`}
          label="stats.deaths"
          color="§c"
        />
      </StatRow>
    </StatTable>
  );
}

function CaptureTheWoolPage({ children }: { children: ReactNode }) {
  return (
    <>
      <MainTable name="§6Overall">
        <StatRow>
          <Stat path="captureTheWool.wins" color="§a" />
          <Stat path="captureTheWool.losses" color="§c" />
          <Stat path="captureTheWool.wlr" color="§6" />
          <Stat path="captureTheWool.draws" color="§e" />
        </StatRow>
        <StatRow>
          <Stat path="captureTheWool.kills" color="§a" />
          <Stat path="captureTheWool.deaths" color="§c" />
          <Stat path="captureTheWool.kdr" color="§6" />
          <Stat path="captureTheWool.assists" color="§e" />
        </StatRow>
        <StatRow>
          <Stat path="captureTheWool.woolPickedUp" color="§2" />
          <Stat path="captureTheWool.woolCaptured" color="§b" />
        </StatRow>
        <StatRow>
          <Stat
            path="captureTheWool.fastestWin"
            color="§e"
            format={formatTime}
            session={false}
            shown={({ captureTheWool }) => captureTheWool.fastestWin > 0}
          />
          <Stat
            path="captureTheWool.fastestWoolCapture"
            color="§6"
            format={formatTime}
            session={false}
            shown={({ captureTheWool }) =>
              captureTheWool.fastestWoolCapture > 0
            }
          />
          <Stat
            path="captureTheWool.longestGame"
            color="§d"
            format={formatTime}
            session={false}
            shown={({ captureTheWool }) => captureTheWool.longestGame > 0}
          />
        </StatRow>
        {children}
      </MainTable>
      <SubTables>
        <WoolHolderTable
          title="game.sections.againstWoolHolder"
          kills="killsOnWoolHolder"
          deaths="deathsToWoolHolder"
        />
        <WoolHolderTable
          title="game.sections.asWoolHolder"
          kills="killsAsWoolHolder"
          deaths="deathsAsWoolHolder"
        />
      </SubTables>
    </>
  );
}

function Page({ mode, submode }: { mode: Mode; submode: string | null }) {
  const { session } = usePage();
  const progression = session && (
    <StatRow>
      <Stat path="level" label="stats.levelsGained" color="§b" />
      <Stat path="exp" label="stats.expGained" color="§b" />
    </StatRow>
  );

  if (mode === "woolwars") {
    return (
      <WoolWars submode={submode as WoolWarsSubmode}>{progression}</WoolWars>
    );
  }
  return mode === "sheepwars" ? (
    <SheepWars>{progression}</SheepWars>
  ) : (
    <CaptureTheWoolPage>{progression}</CaptureTheWoolPage>
  );
}

export const WOOL_GAMES_PAGE: StatsGame<WoolGames, Mode> = {
  Overview,
  Page,
  sessionProgression: true,
  level: (woolgames) => ({
    key: "exp",
    current: woolgames.levelFormatted,
    natural: woolgames.levelFormatted,
    next: woolgames.nextLevelFormatted,
    progression: woolgames.progression,
  }),
  record: (mode) => (mode === "woolwars" ? "woolwars.overall" : mode),
};
