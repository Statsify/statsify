/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import {
  DUNGEON_CLASSES,
  type DungeonClass,
  type DungeonFloor,
  type DungeonGrade,
} from "@statsify/skyblock";
import { type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { LevelBar, type LevelBarProps, LevelBarRows } from "./components/LevelBar.js";
import { formatTime, prettify } from "@statsify/util";
import { GridRows } from "./components/ItemGrid.js";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const CLASS_COLORS: Record<DungeonClass, string> = {
  healer: "§d",
  mage: "§b",
  berserk: "§c",
  archer: "§6",
  tank: "§7",
};

const GRADE_COLORS: Record<DungeonGrade, string> = {
  "S+": "§6",
  S: "§e",
  A: "§5",
  B: "§a",
  C: "§9",
  D: "§c",
};

interface FloorBoxProps {
  name: string;
  floor: DungeonFloor;
  t: LocalizeFunction;
}

const FloorBox = ({ name, floor, t }: FloorBoxProps) => {
  const { completions, best, fastest, fastestS, fastestSPlus, bestRunClass } = floor;
  const none = t("skyblock.none");

  const formatRunTime = (time?: number) => (time === undefined ? none : formatTime(time));
  const bestScore = best ? `${t(best.score)} ${GRADE_COLORS[best.grade]}${best.grade}` : none;
  const bestRun = bestRunClass
    ? `${CLASS_COLORS[bestRunClass]}${prettify(bestRunClass)}`
    : `§6${none}`;

  const lines: [string, string][] = [
    [t("skyblock.completions"), `§a${t(completions)}`],
    [t("skyblock.bestScore"), `§e${bestScore}`],
    [t("skyblock.fastest"), `§6${formatRunTime(fastest)}`],
    [t("skyblock.fastestS"), `§6${formatRunTime(fastestS)}`],
    [t("skyblock.fastestSPlus"), `§6${formatRunTime(fastestSPlus)}`],
    [t("skyblock.bestRun"), bestRun],
  ];

  return (
    <box direction="column" location="center" width="100%">
      <text margin={{ top: 8, bottom: 4, left: 6, right: 6 }}>{`§l§c${name}`}</text>
      <>
        {lines.map(([label, value], index) => (
          <text margin={{ top: 0, bottom: index === lines.length - 1 ? 8 : 2 }}>
            {`§7${label}: ${value}`}
          </text>
        ))}
      </>
    </box>
  );
};

export interface SkyBlockDungeonsProfileProps extends SkyBlockProfileProps<"dungeons"> {
  mode: "normal" | "master";
}

export const SkyBlockDungeonsProfile = ({
  profile,
  t,
  mode,
  ...card
}: SkyBlockDungeonsProfileProps) => {
  const dungeons = profile.member.dungeons;
  const none = t("skyblock.none");

  const floorKey = mode === "master" ? "skyblock.masterFloor" : "skyblock.floor";
  const floorName = (floor: number) =>
    floor === 0 ? t("skyblock.entrance") : t(floorKey, { floor });
  const noRuns = mode === "master" ? t("skyblock.noMasterModeRuns") : t("skyblock.noRuns");
  const highest = dungeons.highestFloor[mode];

  const sidebar: SidebarItem[] = [
    [t("skyblock.classAverage"), t(dungeons.classAverage), "§2"],
    [t("skyblock.secrets"), t(dungeons.secrets), "§b"],
    [t("stats.class"), dungeons.selectedClass ? prettify(dungeons.selectedClass) : none, "§e"],
    [t("skyblock.highestFloor"), highest === undefined ? none : floorName(highest), "§c"],
  ];

  if (mode === "normal") {
    sidebar.push([t("skyblock.watcherKills"), t(dungeons.watcherKills), "§4"]);
  }

  const classes = DUNGEON_CLASSES.map((name): LevelBarProps => {
    const color = CLASS_COLORS[name];
    const damage = dungeons.mostDamage[mode][name];
    const mostDamage = `§7${t("skyblock.mostDamage")}: ${color}${t(Math.floor(damage))}`;

    return {
      title: prettify(name),
      level: dungeons.classes[name],
      color,
      t,
      notes: damage > 0 ? [mostDamage] : [],
    };
  });

  const floors = dungeons.floors[mode].filter(({ played }) => played > 0);

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          <LevelBar title={t("skyblock.catacombs")} level={dungeons.catacombs} color="§c" t={t} />
        </Table.tr>
        <LevelBarRows bars={classes} columns={3} />
        {floors.length > 0 ? (
          <GridRows columns={4}>
            {floors.map((floor) => (
              <FloorBox name={floorName(floor.floor)} floor={floor} t={t} />
            ))}
          </GridRows>
        ) : (
          <Table.tr>
            <Empty text={noRuns} />
          </Table.tr>
        )}
      </Table.table>
    </Card>
  );
};

export const SkyBlockEssenceProfile = ({
  profile,
  t,
  ...card
}: SkyBlockProfileProps<"dungeons">) => {
  const { essence } = profile.member.dungeons;

  const cells = essence.map(({ type, amount, perks, maxPerks }) => (
    <box direction="column" location="center" width="100%">
      <text margin={{ top: 8, bottom: 4, left: 6, right: 6 }}>{`§d${prettify(type)}`}</text>
      <text margin={{ top: 0, bottom: 4, left: 10, right: 10 }}>
        {amount === undefined ? `§^3^§7${t("stats.notAvailable")}` : `§^3^§f${t(amount)}`}
      </text>
      <text margin={{ top: 0, bottom: 8, left: 10, right: 10 }}>
        {`§7${t("skyblock.perksBought", { bought: t(perks), total: t(maxPerks) })}`}
      </text>
    </box>
  ));

  return (
    <Card {...card} name={profile.displayName}>
      <Table.table>
        <GridRows columns={4}>{cells}</GridRows>
      </Table.table>
    </Card>
  );
};
