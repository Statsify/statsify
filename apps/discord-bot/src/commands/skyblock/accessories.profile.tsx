/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import { If, type SidebarItem } from "#components";
import { Empty } from "./components/Empty.js";
import { RARITY_COLORS, formatFraction, formatMarketNote } from "./skyblock-format.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { arrayGroup, prettify } from "@statsify/util";
import type {
  MemberView,
  MissingAccessory,
  NextTier,
  PowerStat,
  TierUnit,
} from "@statsify/skyblock";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const INACTIVE_SHOWN = 12;
const MAX_POWER_STATS_PER_LINE = 3;

export const getTopInactive = ({ accessories }: Pick<MemberView, "accessories">) =>
  accessories?.inactive.slice(0, INACTIVE_SHOWN) ?? [];

const toEntry = (step: MissingAccessory | NextTier, value: string) => ({
  texture: step.texture,
  name: `${RARITY_COLORS[step.rarity]}${step.name}`,
  value,
});

interface SkyBlockAccessoriesProfileProps extends SkyBlockProfileProps<"accessories"> {
  page: keyof typeof TABLES;
}

interface PowerStatsProps {
  power: string;
  stats: PowerStat[];
  t: LocalizeFunction;
}

const PowerStats = ({ power, stats, t }: PowerStatsProps) => {
  const label = `§7${t("skyblock.powerStats", { power: prettify(power) })}:`;
  const lineCount = Math.ceil(stats.length / MAX_POWER_STATS_PER_LINE);
  const lines = arrayGroup(
    stats.map(({ name, color, value }) => `${color}${value < 0 ? "" : "+"}${t(value)} ${name}`),
    Math.ceil(stats.length / lineCount)
  );

  return (
    <box width="100%" direction="column">
      {lines.map((line, index) => (
        <text>{(index === 0 ? [label, ...line] : line).join(" ")}</text>
      ))}
    </box>
  );
};

export const SkyBlockAccessoriesProfile = ({
  profile,
  t,
  icons,
  page,
  ...card
}: SkyBlockAccessoriesProfileProps) => {
  const { accessories } = profile.member;

  if (!accessories) {
    return (
      <HiddenCard
        {...card}
        profile={profile}
        setting="inventory"
        empty={t("skyblock.noAccessories")}
        t={t}
      />
    );
  }

  const sidebar: SidebarItem[] = [
    [t("skyblock.accessoryPower"), t(accessories.accessoryPower), "§d"],
    [
      t("skyblock.selectedPower"),
      accessories.selectedPower ? prettify(accessories.selectedPower) : t("skyblock.none"),
      "§e",
    ],
    [
      t("skyblock.accessories"),
      formatFraction(t, accessories.unique, accessories.chains, "§a"),
      "§a",
    ],
    [t("skyblock.missing"), t(accessories.missingCount), "§c"],
    [t("skyblock.enrichments"), t(accessories.enrichments), "§b"],
    [t("skyblock.unenriched"), t(accessories.unenriched), "§c"],
    [t("skyblock.recombobulated"), t(accessories.recombobulated), "§d"],
    [t("skyblock.tuningPoints"), t(accessories.tuningPoints), "§6"],
  ];

  const PageTable = TABLES[page];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <PageTable profile={profile} accessories={accessories} t={t} icons={icons} />
    </Card>
  );
};

interface AccessoryTableProps extends Pick<
  SkyBlockProfileProps<"accessories">,
  "profile" | "t" | "icons"
> {
  accessories: NonNullable<MemberView["accessories"]>;
}

const InactiveTable = ({ profile, t, icons }: AccessoryTableProps) => {
  const reasons = {
    duplicate: t("skyblock.duplicate"),
    requirement: t("skyblock.requirementNotMet"),
  };

  const inactive = getTopInactive(profile.member).map((accessory) => {
    const reason =
      accessory.reason === "replaced"
        ? t("skyblock.replacedBy", { name: accessory.replacedBy.name })
        : reasons[accessory.reason];
    const count = accessory.count > 1 ? ` §8×${t(accessory.count)}` : "";

    return {
      texture: accessory.texture,
      name: `${accessory.rarity ? RARITY_COLORS[accessory.rarity] : "§f"}${accessory.name}`,
      value: `§7${reason}${count}`,
    };
  });

  if (inactive.length === 0) {
    return <Empty text={t("skyblock.noInactiveAccessories")} color="§a" />;
  }

  return <ItemGrid items={inactive} icons={icons} columns={1} />;
};

const MissingTable = ({ profile, accessories, t, icons }: AccessoryTableProps) => {
  const { selectedPower, powerStats, market } = accessories;
  const stacked = market || accessories.missing.some(({ outsideBag }) => outsideBag);

  const tierUnits: Record<TierUnit, string> = {
    level: t("skyblock.tierProgress.level"),
    milestone: t("skyblock.tierProgress.milestone"),
    charges: t("skyblock.tierProgress.charges"),
    perfectGems: t("skyblock.tierProgress.perfectGems"),
    runicKills: t("skyblock.tierProgress.runicKills"),
  };

  const getGain = (accessoryPower: number) =>
    `§d${t("skyblock.apGain", { ap: t(accessoryPower) })}`;

  const getStepValue = (step: MissingAccessory) => {
    const { accessoryPower, outsideBag, cost, coinsPerAccessoryPower } = step;
    const gain = getGain(accessoryPower);

    if (outsideBag) return `§d${t("skyblock.apOnceInBag", { ap: t(accessoryPower) })}`;
    if (!market) return gain;

    if (cost === undefined || coinsPerAccessoryPower === undefined) {
      return `${gain} §8• §c${t("skyblock.noBinListing")}`;
    }

    const perAp = t("skyblock.perAp", { coins: t(Math.floor(coinsPerAccessoryPower)) });

    return `${gain} §8• §6${t(Math.floor(cost))} §7(${perAp})`;
  };

  const getTierValue = ({ accessoryPower, unit, has, at }: NextTier) =>
    `${getGain(accessoryPower)} §8• §7${tierUnits[unit]} ${t(has)}/${t(at)}`;

  const missing = accessories.missing.map((step) => toEntry(step, getStepValue(step)));
  const nextTiers = accessories.nextTiers.map((tier) => toEntry(tier, getTierValue(tier)));

  return (
    <>
      <If condition={selectedPower !== undefined && powerStats}>
        {(stats) => <PowerStats power={selectedPower!} stats={stats} t={t} />}
      </If>
      <If condition={nextTiers.length > 0}>
        <box width="100%">
          <text>{`§l${t("skyblock.nextTiers")}`}</text>
        </box>
        <ItemGrid items={nextTiers} icons={icons} stacked />
      </If>
      {missing.length > 0 ? (
        <>
          <box width="100%">
            <text>{`§l${t(market ? "skyblock.cheapestAccessoryPower" : "skyblock.mostAccessoryPower")}`}</text>
          </box>
          <ItemGrid items={missing} icons={icons} stacked={stacked} padLastRow />
        </>
      ) : (
        <Empty text={t("skyblock.noMissingAccessories")} color="§a" />
      )}
      <Empty text={formatMarketNote(t, accessories, profile.gameMode)} />
    </>
  );
};

const TABLES = {
  missing: MissingTable,
  inactive: InactiveTable,
};
