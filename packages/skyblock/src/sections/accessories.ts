/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ACCESSORY_UPGRADES, IGNORED_ACCESSORIES, POWERS } from "#data";
import { add } from "@statsify/math";
import { decodeInventory } from "#nbt";
import { getHotmLevel } from "./hotm.ts";
import { getItemCost } from "#prices";
import { getSlayerLevel } from "./slayers.ts";
import { getResourceTexture } from "#textures";
import { countPerfectGems, decodeContainers, toItemView } from "#items";
import { toSkyBlockLevel } from "#leveling";
import {
  RARITIES,
  type ItemRequirement,
  type ItemTexture,
  type ItemView,
  type ItemsResource,
  type PowerStat,
  type PriceMap,
  type Rarity,
  type TierUnit,
} from "#types";
import type { APIData } from "@statsify/util";

export interface AccessoriesSection {
  accessoryPower: number;
  selectedPower?: string;
  powerStats?: PowerStat[];
  tuningPoints: number;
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

type InactiveAccessory = Pick<ItemView, "id" | "rarity" | "texture"> & {
  name: string;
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

const meetsRequirement = (member: APIData, requirement: ItemRequirement) =>
  requirement.type === "SLAYER"
    ? getSlayerLevel(member, requirement.boss).level >= requirement.level
    : getHotmLevel(member).level >= requirement.tier;

function meetsRequirements(member: APIData, id: string, items: ItemsResource) {
  const requirements = items.items[id]?.requirements ?? [];
  return requirements.every((requirement) => meetsRequirement(member, requirement));
}

// The wiki's scaling of a Power's stats with accessory power.
const getPowerScale = (accessoryPower: number) =>
  29.97 * Math.log(0.0019 * accessoryPower + 1) ** 1.2;

function getPowerStats(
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

const STAT_COLORS: Record<string, string> = {
  Health: "§c",
  Defense: "§a",
  Speed: "§f",
  Strength: "§c",
  Intelligence: "§b",
  "Crit Chance": "§9",
  "Crit Damage": "§9",
  "Attack Speed": "§e",
};

// The wiki's stats for the Powers that need no Power Stone, at a scale of 1.
const LEARNED_POWERS: Record<string, Record<string, number>> = {
  fortuitous: {
    Health: 3.35,
    Defense: 1.2,
    Strength: 4.8,
    "Crit Chance": 4.35,
    "Crit Damage": 4.8,
  },
  pretty: {
    Health: 1.65,
    Defense: 1.2,
    Speed: 0.65,
    Strength: 4.8,
    Intelligence: 10.8,
    "Crit Chance": 0.475,
    "Crit Damage": 1.2,
  },
  protected: {
    Health: 11.75,
    Defense: 10.8,
    Strength: 2.4,
    "Crit Chance": 0.475,
    "Crit Damage": 1.2,
  },
  simple: {
    Health: 5.02,
    Defense: 3.6,
    Speed: 1.2,
    Strength: 3.6,
    Intelligence: 5.4,
    "Crit Chance": 1.45,
    "Crit Damage": 3.6,
  },
  warrior: {
    Health: 3.35,
    Defense: 1.2,
    Strength: 8.4,
    "Crit Chance": 2.4,
    "Crit Damage": 6,
  },
  commando: {
    Health: 5.02,
    Defense: 2.4,
    Strength: 8.4,
    "Crit Chance": 0.475,
    "Crit Damage": 8.4,
  },
  disciplined: {
    Health: 5.02,
    Defense: 2.4,
    Strength: 7.2,
    "Crit Chance": 1.45,
    "Crit Damage": 7.2,
  },
  inspired: {
    Health: 1.65,
    Defense: 1.2,
    Strength: 4.8,
    Intelligence: 16.2,
    "Crit Chance": 0.95,
    "Crit Damage": 3.6,
  },
  ominous: {
    Health: 5.02,
    Speed: 0.95,
    Strength: 3.6,
    Intelligence: 6.1,
    "Crit Chance": 1.45,
    "Crit Damage": 3.6,
    "Attack Speed": 0.9,
  },
  prepared: {
    Health: 12.4,
    Defense: 11.3,
    Strength: 1.95,
    "Crit Chance": 0.4,
    "Crit Damage": 0.95,
  },
};

function getSelectedPowerStats(power: string | undefined, accessoryPower: number) {
  if (!power) return undefined;

  const stone = POWERS[power];

  if (stone) return getPowerStats(stone, accessoryPower);

  const learned = LEARNED_POWERS[power];
  const scale = getPowerScale(accessoryPower);

  return (
    learned &&
    Object.entries(learned).map(([name, value]) => ({
      name,
      color: STAT_COLORS[name],
      value: value * scale,
    }))
  );
}

const isBagAccessory = (id: string, item: ItemsResource["items"][string]) =>
  item.category === "ACCESSORY" && !item.riftOnly && !IGNORED_ACCESSORIES.has(id);

function getBagItems(blob: APIData, contacts: number, items: ItemsResource) {
  const bagItems: Bag["active"] = [];

  for (const nbt of decodeInventory(blob)) {
    if (!nbt) continue;

    const view = toItemView(nbt);

    if (isFormerAccessory(view, items)) continue;

    bagItems.push({ ...view, nbt, power: getAccessoryPower(view.id, view.rarity, contacts) });
  }

  return bagItems;
}

interface InactiveItem {
  item: ItemView;
  reason: InactiveReason;
}

function groupCopies(inactive: InactiveItem[], items: ItemsResource) {
  const groups = new Map<string, InactiveAccessory>();

  for (const { item, reason } of inactive) {
    const { id, rarity, texture } = item;
    const key = `${id}:${reason.reason}`;
    const group = groups.get(key);
    const resource = items.items[id];

    if (group) {
      group.count++;
    } else if (resource) {
      const { name, tier } = resource;
      groups.set(key, { id, name, rarity: rarity ?? tier, texture, count: 1, ...reason });
    }
  }

  return [...groups.values()];
}

function readBag(member: APIData, items: ItemsResource): Bag | null {
  const blob = member.inventory?.bag_contents?.talisman_bag;

  if (!blob) return null;

  const contacts = member.nether_island_player_data?.abiphone?.active_contacts?.length ?? 0;
  const bagItems = getBagItems(blob, contacts, items);
  const strongestFirst = bagItems.toSorted((a, b) => b.power - a.power);

  const owned = new Set(bagItems.map(({ id }) => id));
  const counted = new Set<string>();
  const active: Bag["active"] = [];
  const inactive: InactiveItem[] = [];

  let accessoryPower = 0;

  if (member.rift?.access?.consumed_prism === true) {
    owned.add("RIFT_PRISM");
    counted.add("RIFT_PRISM");
    accessoryPower += getAccessoryPower("RIFT_PRISM", "RARE", 0);
  }

  for (const item of strongestFirst) {
    const { id } = item;
    const upgrades = getUpgrades(id);
    const strongerVariant = upgrades.find((upgrade) => counted.has(upgrade));
    const higherTier = upgrades.find((upgrade) => owned.has(upgrade) && !isVariant(id, upgrade));
    const replacedBy = strongerVariant ?? higherTier;

    if (counted.has(id)) {
      inactive.push({ item, reason: { reason: "duplicate" } });
    } else if (!replacedBy) {
      active.push(item);
      counted.add(id);
    } else if (items.items[replacedBy]) {
      const { name } = items.items[replacedBy];
      inactive.push({ item, reason: { reason: "replaced", replacedBy: { id: replacedBy, name } } });
    }
  }

  for (const item of active) {
    if (meetsRequirements(member, item.id, items)) {
      accessoryPower += item.power;
    } else {
      inactive.push({ item, reason: { reason: "requirement" } });
    }
  }

  return {
    accessoryPower,
    active,
    inactive: groupCopies(inactive, items),
    owned,
    counted,
    contacts,
  };
}

type StoredAccessories = Map<string, { rarity?: Rarity; power: number }>;

async function getStrongestCopies(member: APIData, items: ItemsResource, contacts: number) {
  const strongest: StoredAccessories = new Map();

  for await (const nbt of decodeContainers(member)) {
    const id = nbt.tag?.ExtraAttributes?.id;

    if (id === undefined) continue;

    const resource = items.items[id];

    if (!resource || !isBagAccessory(id, resource)) continue;
    if (!meetsRequirements(member, id, items)) continue;

    const { rarity } = toItemView(nbt);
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
    getProgress: ({ thunder_charge = 0 }) => Math.floor(Number(thunder_charge)),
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
    getProgress: ({ runic_kills = 0 }) => Math.floor(Number(runic_kills)),
  },
};

function getInPlaceTiers({ active, contacts }: Bag, member: APIData, items: ItemsResource) {
  const nextTiers: NextTier[] = [];

  for (const view of active) {
    const upgrade = IN_PLACE_UPGRADES[view.id];
    const item = items.items[view.id];
    const texture = item && getResourceTexture(item);

    if (!upgrade || !view.rarity || !texture) continue;

    const recombobulatedTiers = upgrade.keepsRecombobulator && isRecombobulated(view) ? 1 : 0;
    const ownTier = RARITIES.indexOf(view.rarity) - recombobulatedTiers;
    const next = RARITIES.find((rarity, tier) => tier > ownTier && upgrade.tiers[rarity]);

    if (!next) continue;

    const rarity = RARITIES[RARITIES.indexOf(next) + recombobulatedTiers];

    nextTiers.push({
      id: view.id,
      name: item.name,
      rarity,
      accessoryPower: getAccessoryPower(view.id, rarity, contacts) - view.power,
      texture,
      unit: upgrade.unit,
      has: upgrade.getProgress(getExtraAttributes(view), member),
      at: upgrade.tiers[next]!,
    });
  }

  return nextTiers.toSorted(
    (a, b) => b.accessoryPower - a.accessoryPower || a.name.localeCompare(b.name)
  );
}

// The steps come sorted best first.
function keepBestPerChain(sorted: MissingAccessory[]) {
  const best: MissingAccessory[] = [];

  for (const step of sorted) {
    const sameChain = best.some(
      ({ id }) => getUpgrades(id).includes(step.id) || getUpgrades(step.id).includes(id)
    );
    if (!sameChain) best.push(step);
  }

  return best;
}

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

export async function getAccessories(
  member: APIData,
  items: ItemsResource,
  prices: PriceMap,
  market: boolean
): Promise<AccessoriesSection | null> {
  const bag = readBag(member, items);

  if (!bag) return null;

  const steps = await getMissingAccessories(bag, member, items, market ? prices : undefined);
  const ranked = steps.toSorted(
    (a, b) =>
      Number(b.outsideBag) - Number(a.outsideBag) ||
      (a.coinsPerAccessoryPower ?? Infinity) - (b.coinsPerAccessoryPower ?? Infinity) ||
      b.accessoryPower - a.accessoryPower ||
      a.name.localeCompare(b.name)
  );
  const missing = keepBestPerChain(ranked);
  const storage = member.accessory_bag_storage;
  const selectedPower = storage?.selected_power;
  const listed = Object.keys(items.items).filter((id) => isBagAccessory(id, items.items[id]));

  return {
    accessoryPower: bag.accessoryPower,
    selectedPower: selectedPower === "none" ? undefined : selectedPower,
    powerStats: getSelectedPowerStats(selectedPower, bag.accessoryPower),
    tuningPoints: add(...Object.values<number>(storage?.tuning?.slot_0 ?? {})),
    enrichments: bag.active.filter((view) => view.enrichment).length,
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

  suite("getAccessoryPower", () => {
    it("should count the Hegemony Artifact twice", () => {
      expect(getAccessoryPower("HEGEMONY_ARTIFACT", "LEGENDARY", 0)).toBe(32);
    });

    it("should add one power to the Abicase for every two contacts", () => {
      expect(getAccessoryPower("ABICASE", "RARE", 3)).toBe(9);
      expect(getAccessoryPower("ABICASE", "RARE", 4)).toBe(10);
    });
  });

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
