/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ACCESSORY_UPGRADES, ATTRIBUTE_SHARDS, IGNORED_ACCESSORIES, POWERS } from "#data";
import { add } from "@statsify/math";
import { decodeInventory } from "#nbt";
import { getAttributeLevel } from "./attributes.ts";
import { getHotmLevel } from "./hotm.ts";
import { getItemCost } from "#prices";
import { getSlayerLevel } from "./slayers.ts";
import { resourceTexture } from "#textures";
import { toItemView } from "#items";
import type {
  ItemCost,
  ItemTexture,
  ItemView,
  ItemsResource,
  PlayerStat,
  PowerStat,
  PriceMap,
  Rarity,
  Slots,
} from "#types";
import type { APIData } from "@statsify/util";

export interface AccessoriesSection {
  accessoryPower: number;
  selectedPower?: string;
  powerStats?: PowerStat[];
  tuningPoints: number;
  tuningTotal?: number;
  enrichments: number;
  pricesAsOf: number;
  market: boolean;
  activeCount: number;
  inactive: InactiveAccessory[];
  missing: MissingAccessory[];
}

export type InactiveAccessory = ItemView &
  ({ reason: "duplicate" } | { reason: "replaced"; replacedBy: { id: string; name: string } });

interface MissingAccessory {
  id: string;
  name: string;
  rarity: Rarity;
  // The power counts only what it adds over the tier in the bag it replaces.
  accessoryPower: number;
  outsideBag: boolean;
  cost?: ItemCost;
  coinsPerAccessoryPower?: number;
  texture: ItemTexture;
}

export const TUNING: Record<string, [PlayerStat, number]> = {
  health: ["health", 5],
  defense: ["defense", 1],
  walk_speed: ["speed", 1.5],
  strength: ["strength", 1],
  critical_damage: ["crit_damage", 1],
  critical_chance: ["crit_chance", 0.2],
  attack_speed: ["attack_speed", 0.3],
  intelligence: ["intelligence", 2],
};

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
  active: ItemView[];
  inactive: InactiveAccessory[];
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
const isVariant = (a: string, b: string) => getUpgrades(b).includes(a);

const isPreferredVariant = (variant: string, id: string, power: (id: string) => number) =>
  power(variant) > power(id) || (power(variant) === power(id) && variant < id);

function getAccessoryPower(id: string, rarity: Rarity | undefined, contacts: number) {
  const power = (rarity && ACCESSORY_POWER[rarity]) ?? 0;
  if (id === "HEGEMONY_ARTIFACT") return power * 2;
  if (id === "ABICASE") return power + Math.floor(contacts / 2);
  return power;
}

// The wiki's scaling of a Power's stats with accessory power.
export const getPowerScale = (accessoryPower: number) =>
  29.97 * Math.log(0.0019 * accessoryPower + 1) ** 1.2;

export function getPowerStats(
  { accessoryPower: listedAt, stats, bonus }: (typeof POWERS)[string],
  accessoryPower: number
) {
  const scale = getPowerScale(accessoryPower);
  const listedScale = getPowerScale(listedAt);
  const scaled = stats.map((stat) => ({
    ...stat,
    value: (stat.value * scale) / listedScale,
  }));

  for (const extra of bonus) {
    const stat = scaled.find(({ name }) => name === extra.name);
    if (stat) stat.value = add(stat.value, extra.value);
    else scaled.push({ ...extra });
  }

  return scaled;
}

const isBagAccessory = (id: string, item: ItemsResource["items"][string]) =>
  item.category === "ACCESSORY" && !item.riftOnly && !IGNORED_ACCESSORIES.has(id);

function getStoredAccessories(member: APIData, items: ItemsResource) {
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

    for (const item of decodeInventory(blob)) {
      const id = item?.tag?.ExtraAttributes?.id;
      if (!item || id === undefined) continue;

      const resource = items.items[id];
      if (resource && isBagAccessory(id, resource)) stored.push(toItemView(item));
    }
  }

  return stored;
}

export function readBag(member: APIData, items: ItemsResource): Bag | null {
  const bag = member.inventory?.bag_contents?.talisman_bag;
  if (!bag) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;

  const views = decodeInventory(bag)
    .filter((item) => item !== null)
    .map(toItemView)
    .filter((view) => !isFormerAccessory(view, items))
    .map((view) => ({ ...view, power: getAccessoryPower(view.id, view.rarity, contacts) }))
    .sort((a, b) => b.power - a.power);

  const hasPrism = member.rift?.access?.consumed_prism === true;
  const counted = new Set(hasPrism ? ["RIFT_PRISM"] : []);
  const owned = new Set([...counted, ...views.map(({ id }) => id)]);
  const active: typeof views = [];
  const inactive: InactiveAccessory[] = [];

  for (const { power, ...view } of views) {
    const upgrades = getUpgrades(view.id);
    const replacedBy =
      upgrades.find((id) => counted.has(id)) ??
      upgrades.find((id) => owned.has(id) && !isVariant(view.id, id));

    if (counted.has(view.id)) {
      inactive.push({ ...view, reason: "duplicate" });
    } else if (replacedBy) {
      const replacement = items.items[replacedBy];
      if (!replacement) continue;

      inactive.push({
        ...view,
        reason: "replaced",
        replacedBy: { id: replacedBy, name: replacement.name },
      });
    } else {
      active.push({ ...view, power });
      counted.add(view.id);
    }
  }

  const hotmTier = getHotmLevel(member).level;
  const meetsRequirements = ({ id }: ItemView) =>
    (items.items[id]?.requirements ?? []).every((requirement) =>
      requirement.type === "SLAYER"
        ? getSlayerLevel(member, requirement.boss).level >= requirement.level
        : hotmTier >= requirement.tier
    );

  const eligible = active.filter(meetsRequirements);
  const accessoryPower = add(
    ...eligible.map(({ power }) => power),
    hasPrism ? getAccessoryPower("RIFT_PRISM", "RARE", 0) : 0
  );

  return {
    accessoryPower,
    activeCount: eligible.length + Number(hasPrism),
    active,
    inactive,
    owned,
    contacts,
  };
}

// An accessory in the inventory gives its stats but no accessory power.
export function getHeldAccessories(inventory: Slots, items: ItemsResource, owned: Set<string>) {
  const held = new Map<string, ItemView>();

  for (const view of inventory) {
    if (!view || held.has(view.id) || owned.has(view.id)) continue;

    const resource = items.items[view.id];
    if (resource && isBagAccessory(view.id, resource)) held.set(view.id, view);
  }

  return [...held.values()];
}

// Of two variants that replace each other, the first one listed counts.
export function getHighestTiers(accessories: ItemView[]) {
  const indexes = new Map(accessories.map(({ id }, index) => [id, index]));

  return accessories.filter(
    ({ id }, index) =>
      !getUpgrades(id).some(
        (upgrade) =>
          indexes.has(upgrade) && (!isVariant(id, upgrade) || indexes.get(upgrade)! < index)
      )
  );
}

function getSteps(
  { active, owned, contacts }: Bag,
  member: APIData,
  items: ItemsResource,
  prices: PriceMap | undefined
) {
  const bestStored = new Map<string, ItemView>();
  for (const view of getStoredAccessories(member, items)) {
    const kept = bestStored.get(view.id);
    const power = getAccessoryPower(view.id, view.rarity, contacts);
    if (!kept || power > getAccessoryPower(kept.id, kept.rarity, contacts)) {
      bestStored.set(view.id, view);
    }
  }

  const storedPower = (id: string) => getAccessoryPower(id, bestStored.get(id)?.rarity, contacts);
  const outsideBag = new Map(
    [...bestStored].filter(
      ([id]) =>
        !getUpgrades(id).some(
          (upgrade) =>
            bestStored.has(upgrade) &&
            isVariant(id, upgrade) &&
            isPreferredVariant(upgrade, id, storedPower)
        )
    )
  );

  const steps: MissingAccessory[] = [];
  for (const [id, item] of Object.entries(items.items)) {
    if (!item.tier || !isBagAccessory(id, item) || owned.has(id)) continue;

    const upgrades = getUpgrades(id);
    if (upgrades.some((upgrade) => owned.has(upgrade))) continue;
    if (upgrades.some((upgrade) => outsideBag.has(upgrade))) continue;

    let replacedPower = 0;
    for (const view of active) {
      if (!getUpgrades(view.id).includes(id)) continue;
      replacedPower = Math.max(replacedPower, getAccessoryPower(view.id, view.rarity, contacts));
    }

    const view = outsideBag.get(id);
    const rarity = view?.rarity ?? item.tier;
    const gain = getAccessoryPower(id, rarity, contacts) - replacedPower;
    const texture = resourceTexture(item);
    if (gain <= 0 || !texture) continue;

    const cost = view ? undefined : getItemCost(prices?.entries[id]);
    steps.push({
      id,
      name: item.name,
      rarity,
      accessoryPower: gain,
      outsideBag: view !== undefined,
      cost,
      coinsPerAccessoryPower: cost && cost.coins / gain,
      texture,
    });
  }

  return steps;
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

const TUNING_BOX = ATTRIBUTE_SHARDS.shards.find(({ attribute }) => attribute === "tuning_box")!;

// Nothing lists what Tuning Box I to IX give.
function getTuningTotal(
  member: APIData,
  accessoryPower: number,
  enrichments: number,
  spent: number
) {
  const box = getAttributeLevel(TUNING_BOX, member);
  const maxBox = ATTRIBUTE_SHARDS.levels[TUNING_BOX.rarity].length;
  if (box > 0 && box < maxBox) return;

  const total = Math.floor(accessoryPower / 10) + enrichments + (box === 0 ? 0 : 13);
  return total < spent ? undefined : total;
}

export function getAccessorySteps(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
) {
  const bag = readBag(member, items);
  if (!bag) return null;

  const highestAccessoryPower: number | undefined =
    member.accessory_bag_storage?.highest_magical_power;
  return {
    accessoryPower: bag.accessoryPower,
    highestAccessoryPower,
    steps: getSteps(bag, member, items, market ? prices : undefined),
  };
}

export function getAccessories(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
): AccessoriesSection | null {
  const bag = readBag(member, items);
  if (!bag) return null;

  const steps = getSteps(bag, member, items, market ? prices : undefined).toSorted(
    (a, b) =>
      Number(b.outsideBag) - Number(a.outsideBag) ||
      (a.coinsPerAccessoryPower ?? Infinity) - (b.coinsPerAccessoryPower ?? Infinity) ||
      b.accessoryPower - a.accessoryPower ||
      a.name.localeCompare(b.name)
  );

  const storage = member.accessory_bag_storage;
  const tuning: Record<string, number> = storage?.tuning?.slot_0 ?? {};
  const tuningPoints = add(...Object.values(tuning));
  const enrichments = bag.active.filter((view) => view.enrichment).length;
  const stone = storage?.selected_power ? POWERS[storage.selected_power] : undefined;

  return {
    accessoryPower: bag.accessoryPower,
    selectedPower: storage?.selected_power,
    powerStats: stone && getPowerStats(stone, bag.accessoryPower),
    tuningPoints,
    tuningTotal: getTuningTotal(member, bag.accessoryPower, enrichments, tuningPoints),
    enrichments,
    pricesAsOf: prices.asOf,
    market,
    activeCount: bag.activeCount,
    inactive: bag.inactive,
    missing: keepBestPerChain(steps),
  };
}
