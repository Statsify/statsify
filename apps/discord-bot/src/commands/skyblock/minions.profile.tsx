/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { formatProgress } from "./skyblock-format.js";
import type { MemberView } from "@statsify/skyblock";
import type { SidebarItem } from "#components";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const getMinionIcons = ({ minions }: MemberView) =>
  (minions?.minions ?? []).map(({ texture }) => texture).filter((texture) => texture !== undefined);

export const SkyBlockMinionsProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const minions = profile.member.minions!;

  const sidebar: SidebarItem[] = [
    [t("skyblock.uniqueCrafts"), t(minions.unique), "§a"],
    [t("skyblock.minionSlots"), t(minions.slots.total), "§e"],
  ];

  if (minions.slots.next !== undefined)
    sidebar.push([
      t("skyblock.nextSlot"),
      t("skyblock.craftsToGo", { count: minions.slots.next - minions.unique }),
      "§7",
    ]);

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {minions.minions.length > 0 ? (
        <ItemGrid
          items={minions.minions.map(({ texture, name, tier, maxTier }) => ({
            texture,
            name: `§f${name.replace(/ Minion$/, "")}`,
            value: formatProgress(t, tier, maxTier),
          }))}
          icons={icons}
          columns={3}
          spreadLastRow
        />
      ) : (
        <Empty text={t("skyblock.noMinions")} />
      )}
    </Card>
  );
};
