/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeInventory } from "#nbt";
import { setImmediate } from "node:timers/promises";
import type { APIData } from "@statsify/util";
import type { InventoryId } from "#types";

const BAGS = {
  accessoryBag: "talisman_bag",
  potionBag: "potion_bag",
  fishingBag: "fishing_bag",
  quiver: "quiver",
  sacksBag: "sacks_bag",
} as const satisfies Partial<Record<InventoryId, string>>;

export const sortByKey = (blobs: Record<string, APIData> = {}) =>
  Object.entries(blobs)
    .toSorted(([a], [b]) => Number(a) - Number(b))
    .map(([, blob]) => blob);

type GetTool = (blob: APIData, held: boolean) => APIData | null;

// The used-up Hunting Toolkit item sits beside the tools.
function getToolkitSlots(toolkit: APIData, getTool: GetTool) {
  const slots: APIData[] = [];
  for (const [kind, tools] of Object.entries(toolkit)) {
    if (!Array.isArray(tools) || kind === "HUNTING_TOOLKIT") continue;

    for (const [slot, blob] of tools.entries()) {
      // IN_USE marks a tool taken out of the toolkit into an inventory.
      const held = Boolean(toolkit.IS_UNLOCKED) && toolkit.IN_USE?.[kind]?.[slot] !== true;
      const tool = blob && getTool(blob, held);
      if (tool) slots.push(tool);
    }
  }
  return slots;
}

// Each blob is a synchronous gunzip.
async function decode(blob: APIData) {
  await setImmediate();
  return decodeInventory(blob);
}

export async function getInventories(member: APIData, getTool: GetTool) {
  const inventory = member.inventory;
  if (!inventory?.inv_contents) return null;

  const inventories: Partial<Record<InventoryId, (APIData | null)[]>> = {
    inventory: await decode(inventory.inv_contents),
  };

  if (inventory.ender_chest_contents)
    inventories.enderChest = await decode(inventory.ender_chest_contents);
  const backpacks = await Array.fromAsync(sortByKey(inventory.backpack_contents), decode);
  inventories.backpacks = backpacks.flat();
  if (inventory.personal_vault_contents)
    inventories.personalVault = await decode(inventory.personal_vault_contents);

  for (const id of Object.keys(BAGS) as (keyof typeof BAGS)[]) {
    const blob = inventory.bag_contents?.[BAGS[id]];
    // oxlint-disable-next-line no-await-in-loop -- yields to other requests
    if (blob) inventories[id] = await decode(blob);
  }

  const farming = member.garden_player_data?.farming_toolkit;
  if (farming) inventories.farmingToolkit = getToolkitSlots(farming, getTool);
  const hunting = member.foraging?.hunting_toolkit;
  if (hunting) inventories.huntingToolkit = getToolkitSlots(hunting, getTool);

  const rift = member.rift?.inventory;
  if (rift?.inv_contents) inventories.riftInventory = await decode(rift.inv_contents);
  if (rift?.ender_chest_contents)
    inventories.riftEnderChest = await decode(rift.ender_chest_contents);

  return inventories;
}
