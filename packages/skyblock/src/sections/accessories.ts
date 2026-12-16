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
import { getResourceTexture } from "#textures";
import { countPerfectGems, decodeContainers, nbtNumber, toItemView } from "#items";
import { toSkyBlockLevel } from "#leveling";
import { scaleStats, sumStats } from "#lore";
import {
  RARITIES,
  type ItemTexture,
  type ItemView,
  type ItemsResource,
  type PriceMap,
  type Rarity,
  type Stats,
  type TierUnit,
} from "#types";
import type { APIData } from "@statsify/util";

export interface AccessoriesSection {
  accessoryPower: number;
  selectedPower?: string;
  powerStats?: Stats;
  tuningPoints: number;
  tuningTotal?: number;
  enrichments: number;
  unenriched: number;
  recombobulated: number;
  unique: number;
  chains: number;
  pricesAsOf: number;
  market: boolean;
  inactive: InactiveAccessory[];
  missing: MissingAccessory[];
  missingCount: number;
  nextTiers: NextTier[];
}

type InactiveReason =
  | { reason: "duplicate" }
  | { reason: "requirement" }
  | { reason: "replaced"; replacedBy: { id: string; name: string } };

type InactiveAccessory = Pick<ItemView, "id" | "name" | "rarity" | "texture"> & {
  count: number;
} & InactiveReason;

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

export interface NextTier {
  id: string;
  name: string;
  rarity: Rarity;
  accessoryPower: number;
  texture: ItemTexture;
  unit: TierUnit;
  has: number;
  at: number;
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

const ENRICHABLE_RARITIES = RARITIES.slice(RARITIES.indexOf("LEGENDARY"));

type BagItem = ItemView & { nbt: APIData };

const getExtraAttributes = ({ nbt }: BagItem): APIData => nbt.tag?.ExtraAttributes ?? {};
const isRecombobulated = (item: BagItem) => getExtraAttributes(item).rarity_upgrades > 0;

interface Bag {
  accessoryPower: number;
  active: (BagItem & { power: number })[];
  inactive: InactiveAccessory[];
  owned: Set<string>;
  counted: Set<string>;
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

// The wiki's scaling of a Power's stats with accessory power.
const getPowerScale = (accessoryPower: number) =>
  29.97 * Math.log(0.0019 * accessoryPower + 1) ** 1.2;

const getPowerStats = (
  { accessoryPower: listedAt, stats, bonus }: (typeof POWERS)[string],
  accessoryPower: number
) => sumStats([scaleStats(stats, getPowerScale(accessoryPower) / getPowerScale(listedAt)), bonus]);

const LEARNED_POWERS: Record<string, Stats> = {
  fortuitous: {
    health: 3.35,
    defense: 1.2,
    strength: 4.8,
    crit_chance: 4.35,
    crit_damage: 4.8,
  },
  pretty: {
    health: 1.65,
    defense: 1.2,
    speed: 0.65,
    strength: 4.8,
    intelligence: 10.8,
    crit_chance: 0.475,
    crit_damage: 1.2,
  },
  protected: {
    health: 11.75,
    defense: 10.8,
    strength: 2.4,
    crit_chance: 0.475,
    crit_damage: 1.2,
  },
  simple: {
    health: 5.02,
    defense: 3.6,
    speed: 1.2,
    strength: 3.6,
    intelligence: 5.4,
    crit_chance: 1.45,
    crit_damage: 3.6,
  },
  warrior: {
    health: 3.35,
    defense: 1.2,
    strength: 8.4,
    crit_chance: 2.4,
    crit_damage: 6,
  },
  commando: {
    health: 5.02,
    defense: 2.4,
    strength: 8.4,
    crit_chance: 0.475,
    crit_damage: 8.4,
  },
  disciplined: {
    health: 5.02,
    defense: 2.4,
    strength: 7.2,
    crit_chance: 1.45,
    crit_damage: 7.2,
  },
  inspired: {
    health: 1.65,
    defense: 1.2,
    strength: 4.8,
    intelligence: 16.2,
    crit_chance: 0.95,
    crit_damage: 3.6,
  },
  ominous: {
    health: 5.02,
    speed: 0.95,
    strength: 3.6,
    intelligence: 6.1,
    crit_chance: 1.45,
    crit_damage: 3.6,
    attack_speed: 0.9,
  },
  prepared: {
    health: 12.4,
    defense: 11.3,
    strength: 1.95,
    crit_chance: 0.4,
    crit_damage: 0.95,
  },
};

export function getSelectedPowerStats(
  power: string | undefined,
  accessoryPower: number
): Stats | undefined {
  if (!power) return undefined;

  const stone = POWERS[power];
  if (stone) return getPowerStats(stone, accessoryPower);

  const learned = LEARNED_POWERS[power];
  return learned && scaleStats(learned, getPowerScale(accessoryPower));
}

const isBagAccessory = (id: string, item: ItemsResource["items"][string]) =>
  item.category === "ACCESSORY" && !item.riftOnly && !IGNORED_ACCESSORIES.has(id);

async function getStoredAccessories(member: APIData, items: ItemsResource) {
  const stored: ItemView[] = [];
  for await (const item of decodeContainers(member)) {
    const id = item.tag?.ExtraAttributes?.id;
    if (id === undefined) continue;

    const resource = items.items[id];
    if (resource && isBagAccessory(id, resource)) stored.push(toItemView(item));
  }

  return stored;
}

export function readBag(member: APIData, items: ItemsResource): Bag | null {
  const bag = member.inventory?.bag_contents?.talisman_bag;
  if (!bag) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;

  const views = decodeInventory(bag)
    .filter((item) => item !== null)
    .map((nbt) => ({ ...toItemView(nbt), nbt }))
    .filter((view) => !isFormerAccessory(view, items))
    .map((view) => ({ ...view, power: getAccessoryPower(view.id, view.rarity, contacts) }))
    .sort((a, b) => b.power - a.power);

  const hasPrism = member.rift?.access?.consumed_prism === true;
  const counted = new Set(hasPrism ? ["RIFT_PRISM"] : []);
  const owned = new Set([...counted, ...views.map(({ id }) => id)]);
  const active: typeof views = [];
  const inactive = new Map<string, InactiveAccessory>();

  const addInactive = ({ id, rarity, texture }: ItemView, reason: InactiveReason) => {
    const key = `${id}:${reason.reason}`;
    const listed = inactive.get(key);
    if (listed) {
      listed.count++;
      return;
    }

    const resource = items.items[id];
    if (!resource) return;

    const { name, tier } = resource;
    inactive.set(key, { id, name, rarity: rarity ?? tier, texture, count: 1, ...reason });
  };

  for (const view of views) {
    const { id } = view;
    const upgrades = getUpgrades(id);
    const replacedBy =
      upgrades.find((upgrade) => counted.has(upgrade)) ??
      upgrades.find((upgrade) => owned.has(upgrade) && !isVariant(id, upgrade));

    if (counted.has(id)) {
      addInactive(view, { reason: "duplicate" });
    } else if (replacedBy) {
      const replacement = items.items[replacedBy];
      if (!replacement) continue;

      addInactive(view, {
        reason: "replaced",
        replacedBy: { id: replacedBy, name: replacement.name },
      });
    } else {
      active.push(view);
      counted.add(id);
    }
  }

  const hotmTier = getHotmLevel(member).level;
  const meetsRequirements = ({ id }: ItemView) =>
    (items.items[id]?.requirements ?? []).every((requirement) =>
      requirement.type === "SLAYER"
        ? getSlayerLevel(member, requirement.boss).level >= requirement.level
        : hotmTier >= requirement.tier
    );

  const eligible: typeof active = [];
  for (const view of active) {
    if (meetsRequirements(view)) eligible.push(view);
    else addInactive(view, { reason: "requirement" });
  }

  const accessoryPower = add(
    ...eligible.map(({ power }) => power),
    hasPrism ? getAccessoryPower("RIFT_PRISM", "RARE", 0) : 0
  );

  return { accessoryPower, active, inactive: [...inactive.values()], owned, counted, contacts };
}

// An accessory in the inventory gives its stats but no accessory power.
export function getHeldAccessories(
  inventory: (APIData | null)[],
  items: ItemsResource,
  owned: Set<string>
) {
  const held = new Map<string, BagItem>();

  for (const nbt of inventory) {
    if (!nbt) continue;

    const view = toItemView(nbt);
    if (held.has(view.id) || owned.has(view.id)) continue;

    const resource = items.items[view.id];
    if (resource && isBagAccessory(view.id, resource)) held.set(view.id, { ...view, nbt });
  }

  return [...held.values()];
}

// Of two variants that replace each other, the first one listed counts.
export function getHighestTiers(accessories: BagItem[]) {
  const indexes = new Map(accessories.map(({ id }, index) => [id, index]));

  return accessories.filter(
    ({ id }, index) =>
      !getUpgrades(id).some(
        (upgrade) =>
          indexes.has(upgrade) && (!isVariant(id, upgrade) || indexes.get(upgrade)! < index)
      )
  );
}

async function getSteps(
  { active, owned, contacts }: Bag,
  member: APIData,
  items: ItemsResource,
  prices: PriceMap | undefined
) {
  const bestStored = new Map<string, { rarity?: Rarity; power: number }>();
  for (const { id, rarity } of await getStoredAccessories(member, items)) {
    const best = bestStored.get(id);
    const power = getAccessoryPower(id, rarity, contacts);
    if (!best || power > best.power) bestStored.set(id, { rarity, power });
  }

  const outsideBag = new Map(
    [...bestStored].filter(
      ([id, { power }]) =>
        !getUpgrades(id).some((upgrade) => {
          const variant = bestStored.get(upgrade);
          return (
            variant !== undefined &&
            isVariant(id, upgrade) &&
            (variant.power > power || (variant.power === power && upgrade < id))
          );
        })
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
      if (getUpgrades(view.id).includes(id)) replacedPower = Math.max(replacedPower, view.power);
    }

    const stored = outsideBag.get(id);
    const rarity = stored?.rarity ?? item.tier;
    const gain = getAccessoryPower(id, rarity, contacts) - replacedPower;
    const texture = getResourceTexture(item);
    if (gain <= 0 || !texture) continue;

    const cost = stored ? undefined : getItemCost(prices?.entries[id]);
    steps.push({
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

  return steps;
}

interface InPlaceUpgrade {
  unit: TierUnit;
  tiers: Partial<Record<Rarity, number>>;
  getProgress: (attributes: APIData, member: APIData) => number;
  keepsRecombobulator?: boolean;
}

const IN_PLACE_UPGRADES: Record<string, InPlaceUpgrade> = {
  BOOK_OF_PROGRESSION: {
    unit: "level",
    tiers: { UNCOMMON: 100, RARE: 200, EPIC: 300, LEGENDARY: 400, MYTHIC: 500 },
    getProgress: (_, member) => toSkyBlockLevel(member.leveling?.experience ?? 0).level,
  },
  // The Codex follows the milestone claimed, which can lag the bestiary.
  BEASTSLAYERS_CODEX: {
    unit: "milestone",
    tiers: { UNCOMMON: 100, RARE: 150, EPIC: 200, LEGENDARY: 250, MYTHIC: 300 },
    getProgress: (_, member) => member.bestiary?.milestone?.last_claimed_milestone ?? 0,
  },
  PULSE_RING: {
    unit: "charges",
    tiers: { RARE: 150_000, EPIC: 1_000_000, LEGENDARY: 5_000_000 },
    getProgress: ({ thunder_charge = 0 }) => Math.floor(nbtNumber(thunder_charge)),
    keepsRecombobulator: true,
  },
  POWER_RELIC: {
    unit: "perfectGems",
    tiers: { LEGENDARY: 12 },
    getProgress: ({ gems }) => countPerfectGems(gems),
    keepsRecombobulator: true,
  },
  RUNEBOOK: {
    unit: "runicKills",
    tiers: { UNCOMMON: 1, RARE: 10, EPIC: 100, LEGENDARY: 1000 },
    getProgress: ({ runic_kills = 0 }) => Math.floor(nbtNumber(runic_kills)),
  },
};

function getInPlaceTiers({ active, contacts }: Bag, member: APIData, items: ItemsResource) {
  const nextTiers: NextTier[] = [];

  for (const view of active) {
    const upgrade = IN_PLACE_UPGRADES[view.id];
    const item = items.items[view.id];
    const texture = item && getResourceTexture(item);
    if (!upgrade || !view.rarity || !texture) continue;

    const extraTier = upgrade.keepsRecombobulator && isRecombobulated(view) ? 1 : 0;
    const base = RARITIES.indexOf(view.rarity) - extraTier;
    const next = (Object.entries(upgrade.tiers) as [Rarity, number][]).find(
      ([tier]) => RARITIES.indexOf(tier) > base
    );
    if (!next) continue;

    const [tier, at] = next;
    const rarity = RARITIES[RARITIES.indexOf(tier) + extraTier];
    const power =
      getAccessoryPower(view.id, rarity, contacts) -
      getAccessoryPower(view.id, view.rarity, contacts);

    nextTiers.push({
      id: view.id,
      name: item.name,
      rarity,
      accessoryPower: power,
      texture,
      unit: upgrade.unit,
      has: upgrade.getProgress(getExtraAttributes(view), member),
      at,
    });
  }

  return nextTiers.toSorted(
    (a, b) => b.accessoryPower - a.accessoryPower || a.name.localeCompare(b.name)
  );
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
const MAX_TUNING_BOX = ATTRIBUTE_SHARDS.levels[TUNING_BOX.rarity].length;
const MAX_TUNING_BOX_POINTS = 13;
const ACCESSORY_POWER_PER_TUNING_POINT = 10;

// Upgrades can link a chain's tiers and variants in any order.
function countChains(ids: string[]) {
  const roots = new Map(ids.map((id) => [id, id]));
  const getRoot = (id: string): string => (roots.get(id) === id ? id : getRoot(roots.get(id)!));

  for (const id of ids) {
    for (const upgrade of getUpgrades(id)) {
      if (roots.has(upgrade)) roots.set(getRoot(id), getRoot(upgrade));
    }
  }

  return new Set(ids.map(getRoot)).size;
}

function getTuningTotal(
  member: APIData,
  accessoryPower: number,
  enrichments: number,
  spent: number
) {
  const box = getAttributeLevel(TUNING_BOX, member);
  if (box > 0 && box < MAX_TUNING_BOX) return;

  const total =
    Math.floor(accessoryPower / ACCESSORY_POWER_PER_TUNING_POINT) +
    enrichments +
    (box === 0 ? 0 : MAX_TUNING_BOX_POINTS);
  return total < spent ? undefined : total;
}

export async function getAccessorySteps(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
) {
  const bag = readBag(member, items);
  if (!bag) return null;

  return { bag, steps: await getSteps(bag, member, items, market ? prices : undefined) };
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

  const storage = member.accessory_bag_storage;
  const tuning: Record<string, number> = storage?.tuning?.slot_0 ?? {};
  const tuningPoints = add(...Object.values(tuning));
  const enrichments = bag.active.filter((view) => view.enrichment).length;
  const listed = Object.keys(items.items).filter((id) => isBagAccessory(id, items.items[id]));

  return {
    accessoryPower: bag.accessoryPower,
    selectedPower: storage?.selected_power,
    powerStats: getSelectedPowerStats(storage?.selected_power, bag.accessoryPower),
    tuningPoints,
    tuningTotal: getTuningTotal(member, bag.accessoryPower, enrichments, tuningPoints),
    enrichments,
    unenriched: bag.active.filter(
      ({ rarity, enrichment }) => rarity && !enrichment && ENRICHABLE_RARITIES.includes(rarity)
    ).length,
    recombobulated: bag.active.filter(isRecombobulated).length,
    unique: bag.counted.size,
    chains: countChains(listed),
    pricesAsOf: prices.asOf,
    market,
    inactive: bag.inactive,
    missing: missing.slice(0, MISSING_LIMIT),
    missingCount: missing.length,
    nextTiers: getInPlaceTiers(bag, member, items),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("countChains", () => {
    it("should join an accessory's tiers and variants however their upgrades link them", () => {
      const power = ["POWER_TALISMAN", "POWER_RING", "POWER_ARTIFACT", "POWER_RELIC"];
      const dante = ["DANTE_TALISMAN", "DANTE_RING"];

      expect(countChains([])).toBe(0);
      expect(countChains(power)).toBe(1);
      expect(countChains(["POWER_TALISMAN", "POWER_RELIC"])).toBe(1);
      expect(countChains([...power, ...dante, "RUNEBOOK"])).toBe(3);
    });
  });
}
