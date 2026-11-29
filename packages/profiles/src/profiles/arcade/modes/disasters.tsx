/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ARCADE, cardColors } from "@statsify/catalog";
import {
  ArcadeModes,
  DisasterSurvivals,
  Disasters,
  DisastersDeaths,
  SubModeForMode,
} from "@statsify/schemas";
import type { LocalizeFunction } from "../../../types.js";
import { Table } from "../../../components/index.js";
import { arrayGroup, formatTime } from "@statsify/util";

const color = cardColors(ARCADE, "disasters");

interface DisastersTableProps {
  stats: Disasters;
  submode: SubModeForMode<ArcadeModes, "disasters">;
  t: LocalizeFunction;
}

export const DisastersTable = ({ stats, t, submode }: DisastersTableProps) => {
  if (submode.api === "survivals")
    return <DisastersSurvivalsTable stats={stats} t={t} />;
  if (submode.api === "deaths")
    return <DisastersDeathsTable stats={stats} t={t} />;

  return (
    <Table.table>
      <Table.tr>
        <Table.td
          title={t("stats.wins")}
          value={t(stats.wins)}
          color={color("wins")}
        />
        <Table.td
          title={t("stats.losses")}
          value={t(stats.losses)}
          color={color("losses")}
        />
        <Table.td
          title={t("stats.wlr")}
          value={t(stats.wlr)}
          color={color("wlr")}
        />
      </Table.tr>
      <Table.tr>
        <Table.td
          title={t("stats.gamesPlayed")}
          value={t(stats.gamesPlayed)}
          color={color("gamesPlayed")}
        />
        <Table.td
          title={t("stats.playtime")}
          value={formatTime(stats.playtime)}
          color={color("playtime")}
        />
        <Table.td
          title={t("stats.survivals")}
          value={t(stats.survivals.overall)}
          // The catalog keeps the survivals table's white for this stat; the
          // summary draws it in its own color.
          color="§d"
        />
      </Table.tr>
    </Table.table>
  );
};

const DisasterSurvivalsLabels: Record<keyof DisasterSurvivals, string> = {
  overall: "§l§fOVERALL",
  acidRain: "§l§aACID RAIN",
  anvilRain: "§l§7ANVIL RAIN §7[S]",
  batSwarm: "§l§8BAT SWARM §7[S]",
  blackout: "§l§5BLACKOUT §7[S]",
  disco: "§l§dDISCO §7[S]",
  dragons: "§l§5DRAGONS",
  flood: "§l§9FLOOD",
  fragileGround: "§l§7FRAGILE GROUND",
  grounded: "§l§2GROUNDED §7[S]",
  halfHealth: "§l§aHALF HEALTH §7[S]",
  hotPotato: "§l§6HOT POTATO §7[S]",
  hypixelSays: "§l§6HYPIXEL SAYS §7[S]",
  lightning: "§l§eLIGHTNING",
  meteorShower: "§l§cMETEOR SHOWER",
  nuke: "§l§cNUKE §7[S]",
  purge: "§l§aPURGE §7[S]",
  redLightGreenLight: "§l§cRED LIGHT§r§f, §l§aGREEN LIGHT §7[S]",
  sinkhole: "§l§6SINKHOLE",
  solarFlare: "§l§6SOLAR FLARE",
  stampede: "§l§6STAMPEDE",
  swappage: "§l§dSWAPPAGE §7[S]",
  theFloorIsLava: "§l§cTHE FLOOR IS LAVA",
  tntRain: "§l§4TNT RAIN",
  tornado: "§l§7TORNADO",
  werewolf: "§l§cWEREWOLF §7[S]",
  withers: "§l§3WITHERS",
  zombieApocalypse: "§l§2ZOMBIE APOCALYPSE",
};

const DisastersSurvivalsTable = ({
  stats,
  t,
}: Omit<DisastersTableProps, "submode">) => {
  const entries = Object.entries(DisasterSurvivalsLabels) as [
    keyof DisasterSurvivals,
    string,
  ][];

  const rows = arrayGroup(
    entries
      .map(([key, label]) => ({ key, label, survivals: stats.survivals[key] }))
      .toSorted((a, b) => b.survivals - a.survivals),
    2,
  );

  return (
    <>
      {rows.map((row) => (
        <Table.tr>
          {row.map(({ key, label, survivals }) => (
            <Table.td
              title={label}
              value={t(survivals)}
              size="inline"
              color={color(`survivals.${key}`)}
            />
          ))}
        </Table.tr>
      ))}
    </>
  );
};

const DisastersDeathsLabels: Record<keyof DisastersDeaths, string> = {
  overall: "§l§fOVERALL",
  acidRain: "§l§aACID RAIN",
  anvilRain: "§l§7ANVIL RAIN §7[S]",
  batSwarm: "§l§8BAT SWARM §7[S]",
  disco: "§l§dDISCO §7[S]",
  dragons: "§l§5DRAGONS",
  fall: "§l§eFALL",
  flood: "§l§9FLOOD",
  hotPotato: "§l§6HOT POTATO §7[S]",
  hypixelSays: "§l§6HYPIXEL SAYS §7[S]",
  lightning: "§l§eLIGHTNING",
  nuke: "§l§cNUKE §7[S]",
  redLightGreenLight: "§l§cRED LIGHT§r§f, §l§aGREEN LIGHT §7[S]",
  sinkhole: "§l§6SINKHOLE",
  solarFlare: "§l§6SOLAR FLARE",
  stampede: "§l§6STAMPEDE",
  theFloorIsLava: "§l§cTHE FLOOR IS LAVA",
  tntRain: "§l§4TNT RAIN",
  tornado: "§l§7TORNADO",
  unknown: "§l§4UNKNOWN",
  void: "§l§5VOID",
  werewolf: "§l§cWEREWOLF §7[S]",
  withers: "§l§3WITHERS",
  zombieApocalypse: "§l§2ZOMBIE APOCALYPSE",
};

const DisastersDeathsTable = ({
  stats,
  t,
}: Omit<DisastersTableProps, "submode">) => {
  const entries = Object.entries(DisastersDeathsLabels) as [
    keyof DisastersDeaths,
    string,
  ][];

  const rows = arrayGroup(
    entries
      .map(([key, label]) => ({ key, label, deaths: stats.deaths[key] }))
      .toSorted((a, b) => b.deaths - a.deaths),
    2,
  );

  return (
    <>
      {rows.map((row) => (
        <Table.tr>
          {row.map(({ key, label, deaths }) => (
            <Table.td
              title={label}
              value={t(deaths)}
              size="inline"
              color={color(`deaths.${key}`)}
            />
          ))}
        </Table.tr>
      ))}
    </>
  );
};
