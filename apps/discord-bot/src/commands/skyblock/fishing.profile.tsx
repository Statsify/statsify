/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import {
  type FishingSection,
  type MemberView,
  TROPHY_TIERS,
  type TrophyHunterRank,
} from "@statsify/skyblock";
import { GridRows, ItemCell } from "./components/ItemGrid.js";
import { MEDAL_COLORS } from "./skyblock-format.js";
import { prettify } from "@statsify/util";
import type { ItemIcons } from "./components/ItemSlot.js";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const SEA_CREATURES_SHOWN = 24;

export const getTrophyFishIcons = ({ fishing }: MemberView) =>
  fishing?.trophyFish.map(({ texture }) => texture) ?? [];

interface SkyBlockFishingProfileProps extends SkyBlockProfileProps {
  page: keyof typeof TABLES;
}

export const SkyBlockFishingProfile = ({
  profile,
  t,
  icons,
  page,
  ...card
}: SkyBlockFishingProfileProps) => {
  const fishing = profile.member.fishing;

  if (!fishing) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noFishing")} />;
  }

  const trophyHunterNames: Record<TrophyHunterRank, string> = {
    novice: t("skyblock.trophyHunterRanks.novice"),
    adept: t("skyblock.trophyHunterRanks.adept"),
    expert: t("skyblock.trophyHunterRanks.expert"),
    master: t("skyblock.trophyHunterRanks.master"),
  };

  const sidebar: SidebarItem[] = [
    [t("skyblock.itemsFished"), t(fishing.itemsFished.total), "§b"],
    [t("skyblock.trophyFishCaught"), t(fishing.trophyFishCaught), "§6"],
    [t("skyblock.seaCreatureKills"), t(fishing.seaCreatureKills), "§3"],
    [
      t("skyblock.trophyHunter"),
      fishing.trophyHunter ? trophyHunterNames[fishing.trophyHunter] : t("skyblock.none"),
      "§6",
    ],
  ];

  const PageTable = TABLES[page];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <PageTable fishing={fishing} t={t} icons={icons} />
    </Card>
  );
};

interface FishingTableProps {
  fishing: FishingSection;
  t: LocalizeFunction;
  icons: ItemIcons;
}

const Cell = ({ name, value }: { name: string; value: string }) => (
  <box width="100%" padding={{ left: 8, right: 8, top: 4, bottom: 4 }}>
    <text>{name}</text>
    <div width="remaining" margin={{ left: 4, right: 4 }} />
    <text>{value}</text>
  </box>
);

const StackedCell = ({ name, value }: { name: string; value: string }) => (
  <box width="100%" padding={{ left: 8, right: 8, top: 4, bottom: 4 }}>
    <div direction="column">
      <text align="left" margin={{ top: 0, bottom: 2 }}>
        {name}
      </text>
      <text align="left" margin={{ top: 0, bottom: 0 }}>
        {value}
      </text>
    </div>
    <div width="remaining" />
  </box>
);

const TrophyFishTable = ({ fishing, t, icons }: FishingTableProps) => {
  const fish = fishing.trophyFish.map(({ name, tiers, texture }) => (
    <ItemCell
      texture={texture}
      name={`${TROPHY_TIERS.some((tier) => tiers[tier] > 0) ? "§f" : "§8"}${name}`}
      value={TROPHY_TIERS.map((tier) => `${MEDAL_COLORS[tier]}${t(tiers[tier])}`).join(" §8• ")}
      icons={icons}
      stacked
    />
  ));

  const catches: [string, number][] = [
    [t("skyblock.catches.normal"), fishing.itemsFished.normal],
    [t("skyblock.catches.treasure"), fishing.itemsFished.treasure],
    [t("skyblock.catches.largeTreasure"), fishing.itemsFished.largeTreasure],
    [t("skyblock.catches.outstanding"), fishing.itemsFished.outstanding],
  ];

  const legend = TROPHY_TIERS.map((tier) => `${MEDAL_COLORS[tier]}${prettify(tier)}`).join(" §8• ");

  return (
    <Table.table>
      <Table.ts title={`§b${t("skyblock.itemsFished")}`}>
        <Table.tr>
          {catches.map(([title, count]) => (
            <Table.td title={title} value={t(count)} color="§b" size="small" />
          ))}
        </Table.tr>
      </Table.ts>
      <Table.ts title={`§6${t("skyblock.trophyFish")} §8(${legend}§8)`}>
        <GridRows columns={3}>{fish}</GridRows>
      </Table.ts>
    </Table.table>
  );
};

const TrophyFrogTable = ({ fishing, t }: FishingTableProps) => {
  const frogs = fishing.trophyFrogs.map(({ name, tiers }) => (
    <StackedCell
      name={`${TROPHY_TIERS.some((tier) => tiers[tier]) ? "§f" : "§8"}${name}`}
      value={TROPHY_TIERS.map(
        (tier) => `${tiers[tier] ? MEDAL_COLORS[tier] : "§8"}${prettify(tier)}`
      ).join(" §8• ")}
    />
  ));

  return (
    <Table.table>
      {fishing.trophyFrogsCaught === undefined ? (
        <></>
      ) : (
        <Table.tr>
          <Table.td
            title={t("skyblock.trophyFrogsCaught")}
            value={t(fishing.trophyFrogsCaught)}
            color="§a"
          />
        </Table.tr>
      )}
      <Table.ts title={`§a${t("skyblock.trophyFrogs")}`}>
        <GridRows columns={3}>{frogs}</GridRows>
      </Table.ts>
    </Table.table>
  );
};

const SeaCreatureTable = ({ fishing, t }: FishingTableProps) => {
  const creatures = fishing.seaCreatures
    .slice(0, SEA_CREATURES_SHOWN)
    .map(({ name, kills }) => <Cell name={`§3${name}`} value={`§f${t(kills)}`} />);

  if (creatures.length === 0) return <Empty text={t("skyblock.noSeaCreatures")} />;

  return (
    <Table.table>
      <GridRows columns={3}>{creatures}</GridRows>
    </Table.table>
  );
};

const TABLES = {
  trophyFish: TrophyFishTable,
  trophyFrogs: TrophyFrogTable,
  seaCreatures: SeaCreatureTable,
};
