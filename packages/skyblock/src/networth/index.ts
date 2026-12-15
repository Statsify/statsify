/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type Item,
  ItemNetworthCalculator,
  type Items,
  type NetworthResult,
  ProfileNetworthCalculator,
  parseItems,
  setItems,
} from "skyhelper-networth";
import { ESSENCE_TEXTURES, PET_STATS, getPetName } from "#data";
import {
  type InventoryId,
  type ItemTexture,
  type ItemsResource,
  type PriceMap,
  RARITIES,
  type Rarity,
} from "#types";
import { add } from "@statsify/math";
import { boostedRarity, getPetScorePoints } from "#leveling";
import { decodeInventory } from "#nbt";
import { petKey } from "#price-keys";
import { getItemTexture, getPetTexture, getResourceTexture } from "#textures";
import { hasMarket } from "../profiles.ts";
import { normalizeItemText } from "#lore";
import type { APIData } from "@statsify/util";
import {
  NETWORTH_SECTION,
  SECTIONS,
  type Section,
  type SkyBlockSection,
  VALUES_SECTION,
} from "../sections/index.ts";

interface InventoryValues {
  // A backpack's total adds its icon.
  totals: Partial<Record<InventoryId, number>>;
}

interface MissingPet {
  type: string;
  name: string;
  rarity: Rarity;
  // The price is unset on a profile without the market.
  price?: number;
  // points is the pet score the pet would add.
  points: number;
  texture: ItemTexture;
}

export interface ValuesSection {
  pricesAsOf: number;
  // The inventories are null with the inventory API off.
  inventories: InventoryValues | null;
  // Missing pets are cheapest first, or by name without the market.
  missingPets: MissingPet[];
  missingPetCount: number;
}

export interface NetworthSection {
  total: number;
  unsoulbound: number;
  bank: number;
  coins: number;
  nonCosmetic: number;
  noInventory: boolean;
  pricesAsOf: number;
  categories: Record<string, number>;
  topItems: NetworthItem[];
  unpricedCount: number;
}

interface NetworthItem {
  id: string;
  name: string;
  count: number;
  price: number;
  texture?: ItemTexture;
}

const TOP_ITEMS = 10;

// Sacks and essence come back with neither item nor petData.
type Priced = Omit<Item, "item"> & { item?: APIData; petData?: APIData };

let networthPrices: { asOf: number; prices: Record<string, number> } | undefined;

function toNetworthPrices(map: PriceMap): Record<string, number> {
  if (networthPrices?.asOf !== map.asOf) {
    const prices = Object.fromEntries(
      Object.entries(map.entries).map(([key, { coins }]) => [key, coins])
    );
    networthPrices = { asOf: map.asOf, prices };
  }

  return networthPrices.prices;
}

function getPricedTexture(
  { id, item, petData }: Priced,
  items: ItemsResource
): ItemTexture | undefined {
  // A toolkit's items are bare ExtraAttributes, with no id to draw.
  if (item?.id !== undefined) return getItemTexture(item);
  if (petData) {
    const rarity = boostedRarity(petData);
    return getPetTexture(petData.type, rarity, { skin: petData.skin, items });
  }

  const essence = ESSENCE_TEXTURES[id];
  if (essence) return { kind: "head", skin: essence };

  // Runes of one tier, like RUNE_LIGHTNING_1, have no items resource id.
  const rune = id.startsWith("RUNE_") ? items.items.RUNE : undefined;
  const resource = items.items[id] ?? rune;
  return resource && getResourceTexture(resource);
}

const getPricedItems = ({ types }: NetworthResult) =>
  Object.values(types).flatMap((category) => (category.items ?? []) as Priced[]);

const toNetworthItem = (priced: Priced, items: ItemsResource): NetworthItem => ({
  id: priced.id,
  name: normalizeItemText(priced.name),
  count: priced.count ?? 1,
  price: priced.price,
  texture: getPricedTexture(priced, items),
});

let networthItemsUpdated: number | undefined;

// Our patch stops the library fetching the items resource itself.
function setNetworthItems(resource: APIData) {
  if (networthItemsUpdated === resource.lastUpdated) return;
  setItems(resource.items);
  networthItemsUpdated = resource.lastUpdated;
}

const NETWORTH: Section<"networth"> = {
  needs: ["museum", "prices", "items"],
  async compute({ profile, member, museum, prices, items, rawItems }) {
    setNetworthItems(rawItems!);

    const parsed = (await parseItems(member, museum ?? {})) as Items;
    const calculator = ProfileNetworthCalculator.fromPreParsed(
      member,
      parsed,
      profile.banking?.balance ?? 0
    );
    const options = { prices: toNetworthPrices(prices!) };
    const [total, unstacked, nonCosmetic] = await Promise.all([
      calculator.getNetworth({ ...options, includeItemData: true }),
      calculator.getNetworth({ ...options, stackItems: false }),
      calculator.getNonCosmeticNetworth({ ...options, onlyNetworth: true }),
    ]);

    // The library skips sacks and essence with an amount of 0 instead of pricing them.
    const priceable = Object.values(parsed)
      .flat()
      .filter((item: APIData) => !("amount" in item) || item.amount > 0);

    return {
      total: total.networth,
      unsoulbound: total.unsoulboundNetworth,
      bank: total.bank,
      coins: add(total.purse, total.bank, total.personalBank),
      nonCosmetic: nonCosmetic.networth,
      noInventory: total.noInventory,
      pricesAsOf: prices!.asOf,
      categories: Object.fromEntries(
        Object.entries(total.types).map(([name, category]) => [name, category.total])
      ),
      topItems: getPricedItems(total)
        .toSorted((a, b) => b.price - a.price)
        .slice(0, TOP_ITEMS)
        .map((priced) => toNetworthItem(priced, items!)),
      unpricedCount: priceable.length - getPricedItems(unstacked).length,
    };
  },
};

const MISSING_PETS_LIMIT = 12;

function getCheapestRarity(type: string, rarities: (typeof PET_STATS)[string], map: PriceMap) {
  let cheapest: { rarity: Rarity; price: number } | undefined;
  for (const rarity of Object.keys(rarities) as Rarity[]) {
    const entry = map.entries[petKey({ tier: rarity, type }, 1)];
    if (getPetScorePoints(rarity) === 0 || !entry) continue;
    if (!cheapest || entry.coins < cheapest.price) {
      cheapest = { rarity, price: entry.coins };
    }
  }
  return cheapest;
}

function getMissingPets(
  member: APIData,
  map: PriceMap,
  items: ItemsResource,
  market: boolean
): MissingPet[] {
  const owned = new Set<string>(member.pets_data?.pets?.map(({ type }: APIData) => type));
  const missing = Object.entries(PET_STATS).filter(([type]) => !owned.has(type));

  const toMissingPet = (type: string, rarity: Rarity, price?: number): MissingPet => ({
    type,
    name: getPetName(type),
    rarity,
    price,
    points: getPetScorePoints(rarity),
    texture: getPetTexture(type, rarity, { items }),
  });

  if (!market) {
    const pets: MissingPet[] = [];
    for (const [type, rarities] of missing) {
      const rarity = RARITIES.find((rarity) => rarity in rarities && getPetScorePoints(rarity) > 0);
      if (rarity) pets.push(toMissingPet(type, rarity));
    }
    return pets.toSorted((a, b) => a.name.localeCompare(b.name));
  }

  const priced: { type: string; rarity: Rarity; price: number }[] = [];
  for (const [type, rarities] of missing) {
    const cheapest = getCheapestRarity(type, rarities, map);
    if (cheapest) priced.push({ type, ...cheapest });
  }

  return priced
    .toSorted((a, b) => a.price - b.price)
    .map(({ type, rarity, price }) => toMissingPet(type, rarity, price));
}

const NETWORTH_CATEGORIES = {
  inventory: "inventory",
  enderChest: "enderchest",
  backpacks: "storage",
  personalVault: "personal_vault",
  accessoryBag: "accessories",
  potionBag: "potion_bag",
  fishingBag: "fishing_bag",
  quiver: "quiver",
  sacksBag: "sacks_bag",
  farmingToolkit: "farming_toolkit",
  huntingToolkit: "hunting_toolkit",
  sacks: "sacks",
} as const satisfies Partial<Record<InventoryId, string>>;

const RIFT_INVENTORIES = {
  riftInventory: "inv_contents",
  riftEnderChest: "ender_chest_contents",
} as const satisfies Partial<Record<InventoryId, string>>;

async function getInventoryValues(member: APIData, map: PriceMap): Promise<InventoryValues | null> {
  if (!member.inventory?.inv_contents) return null;

  const options = { prices: toNetworthPrices(map), onlyNetworth: true };
  const { types } = await new ProfileNetworthCalculator(member, {}, 0).getNetworth(options);
  const rift = member.rift?.inventory ?? {};
  const riftTotals = await Promise.all(
    Object.entries(RIFT_INVENTORIES)
      .filter(([, key]) => rift[key])
      .map(async ([id, key]) => {
        const priced = await Promise.all(
          decodeInventory(rift[key])
            // The item calculator throws on an item without ExtraAttributes.
            .filter((item): item is APIData => item?.tag?.ExtraAttributes !== undefined)
            .map((item) => new ItemNetworthCalculator(item).getNetworth(options))
        );
        return [id, add(...priced.map(({ price }) => Math.max(price, 0)))];
      })
  );

  const totals: InventoryValues["totals"] = Object.fromEntries([
    ...Object.entries(NETWORTH_CATEGORIES).map(([id, category]) => [id, types[category].total]),
    ...riftTotals,
  ]);
  return { totals };
}

const VALUES: Section<"values"> = {
  needs: ["prices", "items"],
  async compute({ profile, member, prices, items, rawItems }) {
    setNetworthItems(rawItems!);
    const missingPets = getMissingPets(member, prices!, items!, hasMarket(profile));

    return {
      pricesAsOf: prices!.asOf,
      inventories: await getInventoryValues(member, prices!),
      missingPets: missingPets.slice(0, MISSING_PETS_LIMIT),
      missingPetCount: missingPets.length,
    };
  },
};

export const ALL_SECTIONS: { [K in SkyBlockSection]: Section<K> } = {
  ...SECTIONS,
  [NETWORTH_SECTION]: NETWORTH,
  [VALUES_SECTION]: VALUES,
};
