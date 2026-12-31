/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { GridRows } from "./components/ItemGrid.js";
import { type ItemIcons, ItemSlot } from "./components/ItemSlot.js";
import { formatTime, prettify } from "@statsify/util";
import type {
  DojoBelt,
  DojoGrade,
  DojoTest,
  Faction,
  KuudraTier,
  MemberView,
  ReputationRank,
} from "@statsify/skyblock";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const FACTION_COLORS: Record<Faction, string> = {
  mages: "§5",
  barbarians: "§c",
};

const DOJO_GRADE_COLORS: Record<DojoGrade, string> = {
  S: "§6",
  A: "§5",
  B: "§a",
  C: "§9",
  D: "§e",
  F: "§c",
};

const DOJO_BELT_COLORS: Record<DojoBelt, string> = {
  white: "§f",
  yellow: "§e",
  green: "§a",
  blue: "§9",
  brown: "§6",
  black: "§8",
};

interface CrimsonTableProps {
  crimson: NonNullable<MemberView["crimson"]>;
  t: LocalizeFunction;
}

interface KuudraTableProps extends CrimsonTableProps {
  icons: ItemIcons;
}

const KuudraTable = ({ crimson, t, icons }: KuudraTableProps) => {
  const tierNames: Record<KuudraTier, string> = {
    none: t("skyblock.kuudraTiers.none"),
    hot: t("skyblock.kuudraTiers.hot"),
    burning: t("skyblock.kuudraTiers.burning"),
    fiery: t("skyblock.kuudraTiers.fiery"),
    infernal: t("skyblock.kuudraTiers.infernal"),
  };

  const getWaveLine = (completions: number, highestWave?: number) => {
    if (highestWave !== undefined)
      return `§7${t("skyblock.highestWave", { wave: t(highestWave) })}`;

    return completions > 0 ? "" : `§8${t("skyblock.none")}`;
  };

  return (
    <Table.ts title={`§c${t("skyblock.kuudra")}`}>
      <Table.tr>
        {crimson.kuudra.map(({ tier, completions, highestWave, texture }) => (
          <box direction="column" location="center" width="100%">
            <ItemSlot icon={icons.get(texture)} />
            <text margin={{ top: 4, bottom: 4 }}>{`§c${tierNames[tier]}`}</text>
            <text margin={{ top: 0, bottom: 4 }}>{`§^3^§f${t(completions)}`}</text>
            <text margin={{ top: 0, bottom: 4 }}>{getWaveLine(completions, highestWave)}</text>
          </box>
        ))}
      </Table.tr>
    </Table.ts>
  );
};

const DojoTable = ({ crimson, t }: CrimsonTableProps) => {
  const testNames: Record<DojoTest, string> = {
    mob_kb: t("skyblock.dojoTests.mob_kb"),
    wall_jump: t("skyblock.dojoTests.wall_jump"),
    archer: t("skyblock.dojoTests.archer"),
    sword_swap: t("skyblock.dojoTests.sword_swap"),
    snake: t("skyblock.dojoTests.snake"),
    lock_head: t("skyblock.dojoTests.lock_head"),
    fireball: t("skyblock.dojoTests.fireball"),
  };

  return (
    <Table.ts title={`§6${t("skyblock.dojo")}`}>
      <Table.tr>
        {crimson.dojo.map(({ test, points, grade, time }) => (
          <box direction="column" location="center" width="100%">
            <text margin={{ top: 8, bottom: 4, left: 6, right: 6 }}>{`§6${testNames[test]}`}</text>
            <text margin={{ top: 0, bottom: 4 }}>
              {grade === undefined
                ? `§8${t("skyblock.none")}`
                : `§f${t(points)} ${DOJO_GRADE_COLORS[grade]}${grade}`}
            </text>
            <text margin={{ top: 0, bottom: 8 }}>
              {`§7${time === undefined ? t("skyblock.none") : formatTime(time)}`}
            </text>
          </box>
        ))}
      </Table.tr>
    </Table.ts>
  );
};

export const SkyBlockCrimsonProfile = ({
  profile,
  t,
  icons,
  ...card
}: SkyBlockProfileProps<"crimson">) => {
  const crimson = profile.member.crimson;

  if (!crimson) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noCrimson")} />;
  }

  const { faction, reputation, reputationRanks } = crimson;
  const rankNames: Record<ReputationRank, string> = {
    neutral: t("skyblock.reputationRanks.neutral"),
    friendly: t("skyblock.reputationRanks.friendly"),
    trusted: t("skyblock.reputationRanks.trusted"),
    honored: t("skyblock.reputationRanks.honored"),
    hero: t("skyblock.reputationRanks.hero"),
  };
  const formatReputation = (side: Faction) =>
    `${t(reputation[side])} §7${rankNames[reputationRanks[side]]}`;

  const sidebar: SidebarItem[] = [
    [
      t("skyblock.faction"),
      faction ? `${FACTION_COLORS[faction]}${prettify(faction)}` : t("skyblock.none"),
      "§e",
    ],
    [t("skyblock.reputation.mages"), formatReputation("mages"), FACTION_COLORS.mages],
    [
      t("skyblock.reputation.barbarians"),
      formatReputation("barbarians"),
      FACTION_COLORS.barbarians,
    ],
    [t("skyblock.dojoPoints"), t(crimson.dojoPoints), "§6"],
    [t("skyblock.dojoBelt"), prettify(crimson.dojoBelt), DOJO_BELT_COLORS[crimson.dojoBelt]],
  ];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <KuudraTable crimson={crimson} t={t} icons={icons} />
        <DojoTable crimson={crimson} t={t} />
        <Table.ts title={`§e${t("skyblock.minibosses")}`}>
          <GridRows columns={3}>
            {crimson.minibosses.map(({ boss, kills }) => (
              <Table.td title={prettify(boss)} value={t(kills)} color="§e" size="small" />
            ))}
          </GridRows>
        </Table.ts>
      </Table.table>
    </Card>
  );
};
