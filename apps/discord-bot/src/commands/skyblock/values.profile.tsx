/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { INVENTORIES, RARITY_COLORS } from "@statsify/skyblock/display";
import { ItemGrid, getGridRows, formatPriceAge } from "./components/ItemGrid.js";
import { add } from "@statsify/math";
import type { InventoryId, MemberView } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const MISSING_PETS = 12;

export const getMissingPetIcons = ({ values }: MemberView) =>
  values?.missingPets.slice(0, MISSING_PETS).map(({ texture }) => texture) ?? [];

export const SkyBlockValuesProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const values = profile.member.values!;
  const totals = values.inventories?.totals ?? {};
  const sacks = add(...Object.values(values.inventories?.sacks ?? {}));

  const sidebar: SidebarItem[] = [];
  if (values.inventories)
    sidebar.push([
      t("skyblock.inventoriesWorth"),
      t(Math.floor(add(...Object.values(totals), sacks))),
      "§6",
    ]);
  sidebar.push([t("skyblock.missingPets"), t(values.missingPets.length), "§d"]);

  const inventoryNames: Record<InventoryId, string> = {
    inventory: t("skyblock.inventories.inventory"),
    enderChest: t("skyblock.inventories.enderChest"),
    backpacks: t("skyblock.inventories.backpacks"),
    personalVault: t("skyblock.inventories.personalVault"),
    accessoryBag: t("skyblock.inventories.accessoryBag"),
    potionBag: t("skyblock.inventories.potionBag"),
    fishingBag: t("skyblock.inventories.fishingBag"),
    quiver: t("skyblock.inventories.quiver"),
    sacksBag: t("skyblock.inventories.sacksBag"),
    farmingToolkit: t("skyblock.inventories.farmingToolkit"),
    huntingToolkit: t("skyblock.inventories.huntingToolkit"),
    riftInventory: t("skyblock.inventories.riftInventory"),
    riftEnderChest: t("skyblock.inventories.riftEnderChest"),
  };

  const cells: JSX.Element[] = [];
  for (const id of INVENTORIES) {
    const total = totals[id];
    if (!total) continue;
    cells.push(
      <Table.td title={inventoryNames[id]} value={t(Math.floor(total))} color="§6" size="small" />
    );
  }

  if (sacks > 0) {
    cells.push(
      <Table.td
        title={t("skyblock.inventories.sacks")}
        value={t(Math.floor(sacks))}
        color="§6"
        size="small"
      />
    );
  }

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {cells.length > 0 ? (
        <Table.table>{getGridRows(cells, 4, { spreadLastRow: true })}</Table.table>
      ) : (
        <></>
      )}
      {values.missingPets.length > 0 ? (
        <ItemGrid
          items={values.missingPets
            .slice(0, MISSING_PETS)
            .map(({ texture, name, rarity, price, points }) => ({
              texture,
              name: `${RARITY_COLORS[rarity]}${name} §7+${t(points)}`,
              value: price === undefined ? "" : `§6${t(Math.floor(price))}`,
            }))}
          icons={icons}
          columns={3}
          stacked
          spreadLastRow
        />
      ) : (
        <Empty text={t("skyblock.noMissingPets")} />
      )}
      <Empty text={formatPriceAge(t, values.pricesAsOf)} />
    </Card>
  );
};
