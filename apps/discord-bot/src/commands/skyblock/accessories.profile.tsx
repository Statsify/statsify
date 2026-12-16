/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import type { SidebarItem } from "#components";
import { Empty } from "./components/Empty.js";
import { EmptySection } from "./components/EmptySection.js";
import { RARITY_COLORS, formatFraction, formatPriceAge } from "./skyblock-format.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { StatLines } from "./components/StatLines.js";
import { prettify } from "@statsify/util";
import type { MemberView, MissingAccessory, NextTier, TierUnit } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const INACTIVE_SHOWN = 12;

const getTopInactive = ({ accessories }: MemberView) =>
  accessories?.inactive.slice(0, INACTIVE_SHOWN) ?? [];

const getNextTiers = ({ accessories }: MemberView) => accessories?.nextTiers ?? [];

const toEntry = (step: MissingAccessory | NextTier, value: string) => ({
  texture: step.texture,
  name: `${RARITY_COLORS[step.rarity]}${step.name}`,
  value,
});

interface SkyBlockAccessoriesProfileProps extends SkyBlockProfileProps {
  page: "missing" | "inactive";
}

export const getMissingIcons = (member: MemberView) =>
  [...getNextTiers(member), ...(member.accessories?.missing ?? [])].map(({ texture }) => texture);

export const getInactiveIcons = (member: MemberView) =>
  getTopInactive(member).map(({ texture }) => texture);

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
      <Card {...card} name={profile.displayName}>
        <EmptySection
          setting="inventory"
          newProfile={profile.newProfile}
          empty={t("skyblock.noAccessories")}
          t={t}
        />
      </Card>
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
    [
      t("skyblock.tuningPoints"),
      accessories.tuningTotal === undefined
        ? t(accessories.tuningPoints)
        : `${t(accessories.tuningPoints)}§7/§6${t(accessories.tuningTotal)}`,
      "§6",
    ],
  ];

  if (page === "inactive") {
    const reasons = {
      duplicate: t("skyblock.duplicate"),
      requirement: t("skyblock.requirementNotMet"),
    };

    const inactive = getTopInactive(profile.member).map((view) => {
      const reason =
        view.reason === "replaced"
          ? t("skyblock.replacedBy", { name: view.replacedBy.name })
          : reasons[view.reason];
      const count = view.count > 1 ? ` §8×${t(view.count)}` : "";
      return {
        texture: view.texture,
        name: `${view.rarity ? RARITY_COLORS[view.rarity] : "§f"}${view.name}`,
        value: `§7${reason}${count}`,
      };
    });

    return (
      <Card {...card} name={profile.displayName} sidebar={sidebar}>
        {inactive.length > 0 ? (
          <ItemGrid items={inactive} icons={icons} columns={1} />
        ) : (
          <Empty text={t("skyblock.noInactiveAccessories")} color="§a" />
        )}
      </Card>
    );
  }

  const stacked = accessories.market || accessories.missing.some(({ outsideBag }) => outsideBag);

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
    if (!accessories.market) return gain;
    if (cost === undefined || coinsPerAccessoryPower === undefined) {
      return `${gain} §8• §c${t("skyblock.noBinListing")}`;
    }

    const perAp = t("skyblock.perAp", { coins: t(Math.floor(coinsPerAccessoryPower)) });
    return `${gain} §8• §6${t(Math.floor(cost))} §7(${perAp})`;
  };

  const getTierValue = ({ accessoryPower, unit, has, at }: NextTier) =>
    `${getGain(accessoryPower)} §8• §7${tierUnits[unit]} ${t(has)}/${t(at)}`;

  const missing = accessories.missing.map((step) => toEntry(step, getStepValue(step)));
  const nextTiers = getNextTiers(profile.member).map((tier) => toEntry(tier, getTierValue(tier)));

  const footnote = accessories.market
    ? formatPriceAge(t, accessories.pricesAsOf)
    : t("skyblock.noMarket", { mode: prettify(profile.gameMode) });

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {accessories.selectedPower && accessories.powerStats ? (
        <StatLines
          label={t("skyblock.powerStats", {
            power: prettify(accessories.selectedPower),
          })}
          stats={accessories.powerStats}
          t={t}
        />
      ) : (
        <></>
      )}
      {nextTiers.length > 0 ? (
        <>
          <box width="100%">
            <text>{`§l${t("skyblock.nextTiers")}`}</text>
          </box>
          <ItemGrid items={nextTiers} icons={icons} stacked spreadLastRow />
        </>
      ) : (
        <></>
      )}
      {missing.length > 0 ? (
        <>
          <box width="100%">
            <text>{`§l${t(accessories.market ? "skyblock.cheapestAccessoryPower" : "skyblock.mostAccessoryPower")}`}</text>
          </box>
          <ItemGrid items={missing} icons={icons} stacked={stacked} />
        </>
      ) : (
        <Empty text={t("skyblock.noMissingAccessories")} color="§a" />
      )}
      <Empty text={footnote} />
    </Card>
  );
};
