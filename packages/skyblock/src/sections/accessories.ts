/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ACCESSORY_UPGRADES, IGNORED_ACCESSORIES } from "#data";
import { decodeInventory } from "#nbt";
import { getHotmLevel } from "./hotm.ts";
import { getItemCost } from "#prices";
import { getSlayerLevel } from "./slayers.ts";
import { getResourceTexture } from "#textures";
import { setImmediate } from "node:timers/promises";
import { toItemView } from "#items";
import type {
  ItemRequirement,
  ItemTexture,
  ItemView,
  ItemsResource,
  PriceMap,
  Rarity,
} from "#types";
import type { APIData } from "@statsify/util";

export interface AccessoriesSection {
  accessoryPower: number;
  selectedPower?: string;
  pricesAsOf: number;
  market: boolean;
  activeCount: number;
  missing: MissingAccessory[];
  missingCount: number;
}

export interface MissingAccessory {
  id: string;
  name: string;
  rarity: Rarity;
  // The power counts only what it adds over the tier in the bag it replaces.
  accessoryPower: number;
  outsideBag: boolean;
  cost?: number;
  coinsPerAccessoryPower?: number;
  texture: ItemTexture;
}

const MISSING_LIMIT = 12;

const ACCESSORY_POWER: Partial<Record<Rarity, number>> = {
  COMMON: 3,
  UNCOMMON: 5,
  RARE: 8,
  EPIC: 12,
  LEGENDARY: 16,
  MYTHIC: 22,
};

interface Bag {
  accessoryPower: number;
  activeCount: number;
  active: (ItemView & { power: number })[];
  owned: Set<string>;
  contacts: number;
}

// Some old hats aren't in the items resource, and their rarity marks them.
const isFormerAccessory = ({ id, rarity }: ItemView, items: ItemsResource) => {
  const category = items.items[id]?.category;
  return (
    rarity === "SPECIAL" ||
    rarity === "VERY_SPECIAL" ||
    (category !== undefined && category !== "ACCESSORY")
  );
};

const getUpgrades = (id: string) => ACCESSORY_UPGRADES[id] ?? [];

// Variants list each other, while a higher tier doesn't list its lower one.
const isVariant = (a: string, b: string) =>
  getUpgrades(a).includes(b) && getUpgrades(b).includes(a);

function getAccessoryPower(id: string, rarity: Rarity | undefined, contacts: number) {
  const power = (rarity && ACCESSORY_POWER[rarity]) ?? 0;

  if (id === "HEGEMONY_ARTIFACT") return power * 2;
  if (id === "ABICASE") return power + Math.floor(contacts / 2);

  return power;
}

const meetsRequirement = (member: APIData, requirement: ItemRequirement) =>
  requirement.type === "SLAYER"
    ? getSlayerLevel(member, requirement.boss).level >= requirement.level
    : getHotmLevel(member).level >= requirement.tier;

function meetsRequirements(member: APIData, id: string, items: ItemsResource) {
  const requirements = items.items[id]?.requirements ?? [];
  return requirements.every((requirement) => meetsRequirement(member, requirement));
}

const isBagAccessory = (id: string, item: ItemsResource["items"][string]) =>
  item.category === "ACCESSORY" && !item.riftOnly && !IGNORED_ACCESSORIES.has(id);

async function getStoredAccessories(member: APIData, items: ItemsResource) {
  const { inv_contents, ender_chest_contents, personal_vault_contents, backpack_contents } =
    member.inventory ?? {};
  const blobs = [
    inv_contents,
    ender_chest_contents,
    personal_vault_contents,
    ...Object.values(backpack_contents ?? {}),
  ];

  const stored: ItemView[] = [];

  for (const blob of blobs) {
    if (!blob) continue;

    // oxlint-disable-next-line no-await-in-loop -- decodes one blob per turn of the event loop
    await setImmediate();

    for (const item of decodeInventory(blob)) {
      const id = item?.tag?.ExtraAttributes?.id;

      if (!item || id === undefined) continue;

      const resource = items.items[id];

      if (!resource || !isBagAccessory(id, resource)) continue;
      if (meetsRequirements(member, id, items)) stored.push(toItemView(item));
    }
  }

  return stored;
}

function getBagItems(blob: APIData, contacts: number, items: ItemsResource) {
  const bagItems: Bag["active"] = [];

  for (const nbt of decodeInventory(blob)) {
    if (!nbt) continue;

    const view = toItemView(nbt);

    if (isFormerAccessory(view, items)) continue;

    bagItems.push({ ...view, power: getAccessoryPower(view.id, view.rarity, contacts) });
  }

  return bagItems.toSorted((a, b) => b.power - a.power);
}

// The stronger of two variants in one bag is counted first.
function getReplacement(id: string, counted: Set<string>, owned: Set<string>) {
  const upgrades = getUpgrades(id);

  return (
    upgrades.find((upgrade) => counted.has(upgrade)) ??
    upgrades.find((upgrade) => owned.has(upgrade) && !isVariant(id, upgrade))
  );
}

function readBag(member: APIData, items: ItemsResource): Bag | null {
  const blob = member.inventory?.bag_contents?.talisman_bag;

  if (!blob) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;
  const bagItems = getBagItems(blob, contacts, items);

  const hasPrism = member.rift?.access?.consumed_prism === true;
  const counted = new Set(hasPrism ? ["RIFT_PRISM"] : []);
  const owned = new Set([...counted, ...bagItems.map(({ id }) => id)]);
  const active: Bag["active"] = [];

  for (const item of bagItems) {
    const isReplaced = counted.has(item.id) || getReplacement(item.id, counted, owned);

    if (!isReplaced) {
      active.push(item);
      counted.add(item.id);
    }
  }

  let activeCount = Number(hasPrism);
  let accessoryPower = hasPrism ? getAccessoryPower("RIFT_PRISM", "RARE", 0) : 0;

  for (const item of active) {
    if (meetsRequirements(member, item.id, items)) {
      activeCount++;
      accessoryPower += item.power;
    }
  }

  return {
    accessoryPower,
    activeCount,
    active,
    owned,
    contacts,
  };
}

type StoredAccessories = Map<string, { rarity?: Rarity; power: number }>;

async function getStrongestCopies(member: APIData, items: ItemsResource, contacts: number) {
  const strongest: StoredAccessories = new Map();

  for (const { id, rarity } of await getStoredAccessories(member, items)) {
    const power = getAccessoryPower(id, rarity, contacts);
    const copy = strongest.get(id);

    if (!copy || power > copy.power) strongest.set(id, { rarity, power });
  }

  return strongest;
}

function dropWeakerVariants(stored: StoredAccessories) {
  const kept: StoredAccessories = new Map(stored);

  for (const [id, { power }] of stored) {
    for (const upgrade of getUpgrades(id)) {
      const variant = stored.get(upgrade);

      if (!variant || !isVariant(id, upgrade)) continue;

      const isBetter = variant.power > power || (variant.power === power && upgrade < id);

      if (isBetter) kept.delete(id);
    }
  }

  return kept;
}

function getReplacedPower(id: string, active: Bag["active"]) {
  const replaced = active.filter((item) => getUpgrades(item.id).includes(id));
  return Math.max(0, ...replaced.map(({ power }) => power));
}

async function getMissingAccessories(
  { active, owned, contacts }: Bag,
  member: APIData,
  items: ItemsResource,
  prices: PriceMap | undefined
) {
  const outsideBag = dropWeakerVariants(await getStrongestCopies(member, items, contacts));
  const missing: MissingAccessory[] = [];

  for (const [id, item] of Object.entries(items.items)) {
    if (!item.tier || !isBagAccessory(id, item) || owned.has(id)) continue;
    if (!meetsRequirements(member, id, items)) continue;

    const hasUpgrade = getUpgrades(id).some(
      (upgrade) => owned.has(upgrade) || outsideBag.has(upgrade)
    );

    if (hasUpgrade) continue;

    const stored = outsideBag.get(id);
    const rarity = stored?.rarity ?? item.tier;
    const gain = getAccessoryPower(id, rarity, contacts) - getReplacedPower(id, active);
    const texture = getResourceTexture(item);

    if (gain <= 0 || !texture) continue;

    const cost = stored ? undefined : getItemCost(prices?.entries[id]);

    missing.push({
      id,
      name: item.name,
      rarity,
      accessoryPower: gain,
      outsideBag: stored !== undefined,
      cost,
      coinsPerAccessoryPower: cost === undefined ? undefined : cost / gain,
      texture,
    });
  }

  return missing;
}

// The steps come sorted best first, and a tier lists every tier above it.
export function keepBestPerChain<T extends { id: string }>(sorted: T[]) {
  const best: T[] = [];

  for (const step of sorted) {
    const sameChain = best.some(
      ({ id }) => getUpgrades(id).includes(step.id) || getUpgrades(step.id).includes(id)
    );
    if (!sameChain) best.push(step);
  }

  return best;
}

export async function getAccessorySteps(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
) {
  const bag = readBag(member, items);

  if (!bag) return null;

  const steps = await getMissingAccessories(bag, member, items, market ? prices : undefined);

  return { bag, steps };
}

export async function getAccessories(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
): Promise<AccessoriesSection | null> {
  const accessories = await getAccessorySteps(member, items, prices, market);

  if (!accessories) return null;

  const { bag, steps } = accessories;
  const ranked = steps.toSorted(
    (a, b) =>
      Number(b.outsideBag) - Number(a.outsideBag) ||
      (a.coinsPerAccessoryPower ?? Infinity) - (b.coinsPerAccessoryPower ?? Infinity) ||
      b.accessoryPower - a.accessoryPower ||
      a.name.localeCompare(b.name)
  );
  const missing = keepBestPerChain(ranked);

  return {
    accessoryPower: bag.accessoryPower,
    selectedPower: member.accessory_bag_storage?.selected_power,
    pricesAsOf: prices.asOf,
    market,
    activeCount: bag.activeCount,
    missing: missing.slice(0, MISSING_LIMIT),
    missingCount: missing.length,
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getAccessoryPower", () => {
    it("should count the Hegemony Artifact twice", () => {
      expect(getAccessoryPower("HEGEMONY_ARTIFACT", "LEGENDARY", 0)).toBe(32);
    });

    it("should add one power to the Abicase for every two contacts", () => {
      expect(getAccessoryPower("ABICASE", "RARE", 3)).toBe(9);
      expect(getAccessoryPower("ABICASE", "RARE", 4)).toBe(10);
    });
  });
}
