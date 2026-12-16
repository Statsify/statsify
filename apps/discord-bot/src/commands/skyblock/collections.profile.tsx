/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { EmptySection } from "./components/EmptySection.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { formatProgress } from "./skyblock-format.js";
import type { MemberView } from "@statsify/skyblock";
import type { SidebarItem } from "#components";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const getCategoryItems = (collections: MemberView["collections"], category: string) =>
  collections?.categories.find(({ id }) => id === category)?.items ?? [];

export const getCollectionIcons =
  (category: string) =>
  ({ collections }: MemberView) =>
    getCategoryItems(collections, category)
      .map(({ texture }) => texture)
      .filter((texture) => texture !== undefined);

interface SkyBlockCollectionsProfileProps extends SkyBlockProfileProps {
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
  const items = getCategoryItems(collections, category);

  const sidebar: SidebarItem[] = collections
    ? [
        [t("skyblock.maxed"), `${t(collections.maxed)}§7/${t(collections.total)}`, "§6"],
        [t("skyblock.bossCollections"), t(collections.bossCollections), "§c"],
      ]
    : [];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {collections ? (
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
          spreadLastRow
        />
      ) : (
        <EmptySection
          setting="collections"
          newProfile={profile.newProfile}
          empty={t("skyblock.noCollections")}
          t={t}
        />
      )}
    </Card>
  );
};
