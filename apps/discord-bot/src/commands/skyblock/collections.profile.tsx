/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { If, type SidebarItem } from "#components";
import { ItemGrid } from "./components/ItemGrid.js";
import { formatFraction, formatProgress } from "./skyblock-format.js";
import type { MemberView } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const getCategoryItems = (collections: MemberView["collections"], category: string) =>
  collections?.categories.find(({ id }) => id === category)?.items ?? [];

interface SkyBlockCollectionsProfileProps extends SkyBlockProfileProps<"collections"> {
  category: string;
}

export const SkyBlockCollectionsProfile = ({
  profile,
  t,
  icons,
  category,
  ...card
}: SkyBlockCollectionsProfileProps) => {
  const { collections } = profile.member;

  if (!collections) {
    return (
      <HiddenCard
        {...card}
        profile={profile}
        setting="collections"
        empty={t("skyblock.noCollections")}
        t={t}
      />
    );
  }

  const items = getCategoryItems(collections, category);

  const sidebar: SidebarItem[] = [
    [t("skyblock.maxed"), formatFraction(t, collections.maxed, collections.total), "§6"],
    [t("skyblock.bossCollections"), t(collections.bossCollections), "§c"],
  ];

  const amountsHidden = !profile.newProfile && items.some(({ amount }) => amount === undefined);

  const getHiddenNote = () => {
    if (amountsHidden) return t("skyblock.collectionsHidden");
    return collections.memberHidden ? t("skyblock.memberCollectionsHidden") : undefined;
  };

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <ItemGrid
        items={items.map(({ texture, name, amount, tier, maxTier }) => {
          const progress = formatProgress(t, tier, maxTier);
          return {
            texture,
            name: `§f${name}`,
            value: amount === undefined ? progress : `§b${t(amount)} ${progress}`,
          };
        })}
        icons={icons}
        columns={3}
        stacked
      />
      <If condition={getHiddenNote()}>{(note) => <Empty text={note} color="§c" />}</If>
    </Card>
  );
};
