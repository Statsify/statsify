/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { DUNGEON_CLASSES, type MemberView } from "@statsify/skyblock";
import { type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { LevelBar } from "./components/LevelBar.js";
import { formatTime, prettify } from "@statsify/util";
import { GridRows } from "./components/ItemGrid.js";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const CLASS_COLORS: Record<(typeof DUNGEON_CLASSES)[number], string> = {
  healer: "§d",
  mage: "§b",
  berserk: "§c",
  archer: "§6",
  tank: "§7",
};

type DungeonFloor = NonNullable<MemberView["dungeons"]>["floors"]["normal"][number];

interface FloorBoxProps {
  name: string;
  floor: DungeonFloor;
  t: LocalizeFunction;
}

const FloorBox = ({ name, floor, t }: FloorBoxProps) => {
  const { completions, bestScore, fastest, fastestS, fastestSPlus } = floor;
  const none = t("skyblock.none");

  const formatRunTime = (time?: number) => (time === undefined ? none : formatTime(time));

  const lines: [string, string][] = [
    [t("skyblock.completions"), `§a${t(completions)}`],
    [t("skyblock.bestScore"), `§e${bestScore === undefined ? none : t(bestScore)}`],
    [t("skyblock.fastest"), `§6${formatRunTime(fastest)}`],
    [t("skyblock.fastestS"), `§6${formatRunTime(fastestS)}`],
    [t("skyblock.fastestSPlus"), `§6${formatRunTime(fastestSPlus)}`],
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

export interface SkyBlockDungeonsProfileProps extends SkyBlockProfileProps {
  mode: "normal" | "master";
}

export const SkyBlockDungeonsProfile = ({
  profile,
  t,
  mode,
  ...card
}: SkyBlockDungeonsProfileProps) => {
  const dungeons = profile.member.dungeons!;
  const none = t("skyblock.none");

  const floorKey = mode === "master" ? "skyblock.masterFloor" : "skyblock.floor";
  const floorName = (floor: number) =>
    floor === 0 ? t("skyblock.entrance") : t(floorKey, { floor });
  const highest = dungeons.highestFloor[mode];

  const sidebar: SidebarItem[] = [
    [t("skyblock.classAverage"), t(dungeons.classAverage), "§2"],
    [t("skyblock.secrets"), t(dungeons.secrets), "§b"],
    [t("stats.class"), dungeons.selectedClass ? prettify(dungeons.selectedClass) : none, "§e"],
    [t("skyblock.highestFloor"), highest === undefined ? none : floorName(highest), "§c"],
  ];

  const classes = DUNGEON_CLASSES.map((name) => (
    <LevelBar
      title={prettify(name)}
      level={dungeons.classes[name]}
      color={CLASS_COLORS[name]}
      t={t}
    />
  ));

  const floors = dungeons.floors[mode].filter(({ played }) => played > 0);

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          <LevelBar title={t("skyblock.catacombs")} level={dungeons.catacombs} color="§c" t={t} />
        </Table.tr>
        <Table.tr>{classes}</Table.tr>
        {floors.length > 0 ? (
          <GridRows columns={4}>
            {floors.map((floor) => (
              <FloorBox name={floorName(floor.floor)} floor={floor} t={t} />
            ))}
          </GridRows>
        ) : (
          <Table.tr>
            <Empty text={t("skyblock.noRuns")} />
          </Table.tr>
        )}
      </Table.table>
    </Card>
  );
};
