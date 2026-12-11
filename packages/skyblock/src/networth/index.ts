/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { EQUIPMENT_PIECES } from "../sections/gear.ts";
import {
  type Item,
  ItemNetworthCalculator,
  type Items,
  ProfileNetworthCalculator,
  parseItems,
  setItems,
} from "skyhelper-networth";
import { PET_STATS, getPetName } from "#data";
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
import { decodeAttributes, decodeInventory, decodeNestedInventory } from "#nbt";
import { getInventories, sortByKey } from "../sections/inventories.ts";
import { lookupKeys, petKey } from "#price-keys";
import { getItemTexture, getPetTexture, resourceTexture } from "#textures";
import { hasMarket } from "../profiles.ts";
import { normalizeItemText } from "#lore";
import type { APIData } from "@statsify/util";
import { toToolkitItemView } from "#items";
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
  // Sacks list only the priced items, by id.
  sacks: Record<string, number>;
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
}

export interface NetworthSection {
  total: number;
  unsoulbound: number;
  bank: number;
  coins: number;
  nonCosmetic: { total: number };
  noInventory: boolean;
  museumIncluded: boolean;
  pricesAsOf: number;
  categories: Record<string, { total: number; top: NetworthItem[] }>;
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

const WITHER_ESSENCE_HEAD = "c4db4adfa9bf48ff5d41707ae34ea78bd2371659fcd8cd8934749af4cce9b";

// Sacks and essence come back with neither item nor petData.
type Priced = Omit<Item, "item"> & { item?: APIData; petData?: APIData };

type Parsed = APIData | { id: string; amount: number };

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

  if (id.startsWith("ESSENCE_")) return { kind: "head", skin: WITHER_ESSENCE_HEAD };

  // Runes of one tier, like RUNE_LIGHTNING_1, have no items resource id.
  const rune = id.startsWith("RUNE_") ? items.items.RUNE : undefined;
  const resource = items.items[id] ?? rune;
  return resource && resourceTexture(resource);
}

const toNetworthItem = (priced: Priced, items: ItemsResource): NetworthItem => ({
  id: priced.id,
  name: normalizeItemText(priced.name),
  count: priced.count ?? 1,
  price: priced.price,
  texture: getPricedTexture(priced, items),
});

function countUnpriced(parsed: Items, map: PriceMap) {
  let unpriced = 0;
  for (const counted of Object.values(parsed).flat() as Parsed[]) {
    const keys = "amount" in counted ? [counted.id] : lookupKeys(counted, map);
    if (keys.some((key) => !map.entries[key])) unpriced++;
  }
  return unpriced;
}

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
    const options = { prices: toNetworthPrices(prices!), includeItemData: true };
    const [total, nonCosmetic] = await Promise.all([
      calculator.getNetworth(options),
      calculator.getNonCosmeticNetworth(options),
    ]);

    return {
      total: total.networth,
      unsoulbound: total.unsoulboundNetworth,
      bank: total.bank,
      coins: add(total.purse, total.bank, total.personalBank),
      nonCosmetic: { total: nonCosmetic.networth },
      noInventory: total.noInventory,
      museumIncluded: museum !== undefined,
      pricesAsOf: prices!.asOf,
      categories: Object.fromEntries(
        Object.entries(total.types).map(([name, category]) => [
          name,
          {
            total: category.total,
            top: ((category.items ?? []) as Priced[])
              .slice(0, TOP_ITEMS)
              .map((priced) => toNetworthItem(priced, items!)),
          },
        ])
      ),
      unpricedCount: countUnpriced(parsed, prices!),
    };
  },
};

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

// The library prices a toolkit's tool as an item named from the resource.
function toToolkitItem(blob: APIData, items: ItemsResource): APIData | null {
  const attributes = decodeAttributes(blob);
  const view = toToolkitItemView(attributes, items);
  if (!view) return null;

  return {
    id: 0,
    Count: 1,
    Damage: 0,
    tag: { display: { Name: view.name }, ExtraAttributes: attributes },
  };
}

// The library adds these years in its profile parse, which items skip.
function setCakeBagYears(item: APIData) {
  const attributes = item.tag?.ExtraAttributes;
  if (!attributes?.new_year_cake_bag_data) return;

  const cakes = decodeNestedInventory(attributes.new_year_cake_bag_data);
  attributes.new_year_cake_bag_years = cakes
    .map((cake) => cake?.tag?.ExtraAttributes?.new_years_cake)
    .filter((year) => year !== undefined);
}

// The library's ITEMS_WITH_UNIQUE_MODIFIERS, which it doesn't export.
const UNIQUE_MODIFIER_ITEMS = ["SAFARI_BELT"];

// A unique modifier counts on the first item in the library's order.
const NETWORTH_ORDER = [
  "inventory",
  "enderChest",
  "accessoryBag",
  "personalVault",
  "fishingBag",
  "potionBag",
  "sacksBag",
  "quiver",
  "backpacks",
];

function getNetworthOrder(id: string) {
  const index = NETWORTH_ORDER.indexOf(id);
  return index === -1 ? NETWORTH_ORDER.length : index;
}

function getEquipment(member: APIData) {
  const blobs = [member.inventory?.equipment_contents];
  for (const set of Object.values<APIData>(member.loadout?.equipment ?? {})) {
    if (typeof set === "number") continue;
    blobs.push(...EQUIPMENT_PIECES.map((piece) => set[piece]));
  }

  return blobs.filter((blob) => blob !== undefined).flatMap((blob) => decodeInventory(blob));
}

async function getInventoryValues(
  member: APIData,
  map: PriceMap,
  items: ItemsResource
): Promise<InventoryValues | null> {
  // Networth leaves out a tool its toolkit doesn't hold.
  const unheld = new Set<APIData>();
  const inventories = await getInventories(member, (blob, held) => {
    const item = toToolkitItem(blob, items);
    if (item && !held) unheld.add(item);
    return item;
  });
  if (!inventories) return null;

  const options = { prices: toNetworthPrices(map) };
  const price = async (item: APIData | null) => {
    // The item calculator throws on an item without ExtraAttributes.
    if (!item?.tag?.ExtraAttributes || unheld.has(item)) return null;
    setCakeBagYears(item);
    return new ItemNetworthCalculator(item).getNetworth(options);
  };

  const [priced, pricedIcons, pricedEquipment] = await Promise.all([
    Promise.all(
      Object.entries(inventories).map(
        async ([id, slots]) => [id, await Promise.all(slots.map(price))] as const
      )
    ),
    Promise.all(
      sortByKey(member.inventory?.backpack_icons).map((blob) =>
        price(decodeInventory(blob)[0] ?? null)
      )
    ),
    Promise.all(getEquipment(member).map(price)),
  ]);

  const counted = new Set<string>();
  const getWorth = (result: Item | null) => {
    if (!result) return 0;

    let coins = result.price;
    if (UNIQUE_MODIFIER_ITEMS.includes(result.id)) {
      for (const { type, id, price } of result.calculation ?? []) {
        const key = `${result.id}:${type}:${id}`;
        if (counted.has(key)) coins -= price;
        else counted.add(key);
      }
    }
    return Math.max(coins, 0);
  };

  // Worn and loadout equipment come first in the library's order.
  for (const result of pricedEquipment) getWorth(result);

  const totals: InventoryValues["totals"] = Object.fromEntries(
    priced
      .toSorted(([a], [b]) => getNetworthOrder(a) - getNetworthOrder(b))
      .map(([id, results]) => [id, add(...results.map(getWorth))])
  );
  totals.backpacks = add(totals.backpacks ?? 0, ...pricedIcons.map(getWorth));

  const sacks: InventoryValues["sacks"] = {};
  for (const [id, count] of Object.entries<number>(member.inventory?.sacks_counts ?? {})) {
    const coins = map.entries[id]?.coins;
    if (count > 0 && coins) sacks[id] = count * coins;
  }

  return { totals, sacks };
}

const VALUES: Section<"values"> = {
  needs: ["prices", "items"],
  async compute({ profile, member, prices, items, rawItems }) {
    setNetworthItems(rawItems!);

    return {
      pricesAsOf: prices!.asOf,
      inventories: await getInventoryValues(member, prices!, items!),
      missingPets: getMissingPets(member, prices!, items!, hasMarket(profile)),
    };
  },
};

export const ALL_SECTIONS: { [K in SkyBlockSection]: Section<K> } = {
  ...SECTIONS,
  [NETWORTH_SECTION]: NETWORTH,
  [VALUES_SECTION]: VALUES,
};
