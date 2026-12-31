/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import type { SidebarItem } from "#components";
import { Empty } from "./components/Empty.js";
import { RARITY_COLORS, formatMarketNote } from "./skyblock-format.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { prettify } from "@statsify/util";
import type { MissingAccessory } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockAccessoriesProfile = ({
  profile,
  t,
  icons,
  ...card
}: SkyBlockProfileProps<"accessories">) => {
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
    [t("skyblock.accessories"), t(accessories.activeCount), "§a"],
    [t("skyblock.missing"), t(accessories.missingCount), "§c"],
  ];

  const stacked = accessories.market || accessories.missing.some(({ outsideBag }) => outsideBag);

  const getStepValue = (step: MissingAccessory) => {
    const { accessoryPower, outsideBag, cost, coinsPerAccessoryPower } = step;
    const gain = `§d${t("skyblock.apGain", { ap: t(accessoryPower) })}`;

    if (outsideBag) return `§d${t("skyblock.apOnceInBag", { ap: t(accessoryPower) })}`;
    if (!accessories.market) return gain;

    if (cost === undefined || coinsPerAccessoryPower === undefined) {
      return `${gain} §8• §c${t("skyblock.noBinListing")}`;
    }

    const perAp = t("skyblock.perAp", { coins: t(Math.floor(coinsPerAccessoryPower)) });

    return `${gain} §8• §6${t(Math.floor(cost))} §7(${perAp})`;
  };

  const missing = accessories.missing.map((step) => ({
    texture: step.texture,
    name: `${RARITY_COLORS[step.rarity]}${step.name}`,
    value: getStepValue(step),
  }));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {missing.length > 0 ? (
        <>
          <box width="100%">
            <text>{`§l${t(accessories.market ? "skyblock.cheapestAccessoryPower" : "skyblock.mostAccessoryPower")}`}</text>
          </box>
          <ItemGrid items={missing} icons={icons} stacked={stacked} padLastRow />
        </>
      ) : (
        <Empty text={t("skyblock.noMissingAccessories")} color="§a" />
      )}
      <Empty text={formatMarketNote(t, accessories, profile.gameMode)} />
    </Card>
  );
};
