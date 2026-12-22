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
import { ESSENCE_TEXTURES } from "#data";
import { add } from "@statsify/math";
import { getBoostedRarity } from "#leveling";
import { decodeInventory } from "#nbt";
import { getItemTexture, getPetTexture, getResourceTexture } from "#textures";
import { MIDAS_WEAPONS } from "#price-keys";
import { normalizeItemText } from "#lore";
import type { APIData } from "@statsify/util";
import type { ItemTexture, ItemsResource, PriceMap } from "#types";
import {
  NETWORTH_SECTION,
  SECTIONS,
  type Section,
  type SectionInput,
  type SkyBlockSection,
} from "../sections/index.ts";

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

export type NetworthTotals = Pick<
  NetworthSection,
  "total" | "bank" | "nonCosmetic" | "noInventory"
>;

export interface NetworthItem {
  id: string;
  name: string;
  count: number;
  price: number;
  texture?: ItemTexture;
}

const TOP_ITEMS = 10;

// Sacks and essence come back with neither item nor petData.
type Priced = Omit<Item, "item"> & { item?: APIData; petData?: APIData };

const PRICED_PET_STEPS = [
  { lower: "LVL_1_", higher: "LVL_100_" },
  { lower: "LVL_100_", higher: "LVL_200_" },
];

// skyhelper-networth reads a missing level as 0 coins and slides the levels below it down to that.
function fillPetPrices(prices: Record<string, number>) {
  for (const { lower, higher } of PRICED_PET_STEPS) {
    for (const key of Object.keys(prices)) {
      if (key.startsWith(lower)) prices[key.replace(lower, higher)] ??= prices[key];
    }
  }
}

const STARRED = "STARRED_";

// skyhelper-networth prices a starred item as its plain one only when the starred id has no price.
const isStarredNpcPrice = (key: string, { entries }: PriceMap) =>
  entries[key].source === "npc" && key.startsWith(STARRED) && key.slice(STARRED.length) in entries;

// Without its own price, skyhelper-networth reads a starred Midas weapon's bid as the plain one's.
function fillMidasPrices(prices: Record<string, number>) {
  for (const id of Object.keys(MIDAS_WEAPONS)) {
    if (!id.startsWith(STARRED)) continue;

    const plainId = id.slice(STARRED.length);
    prices[id] ??= prices[MIDAS_WEAPONS[plainId].key] ?? prices[plainId];
  }
}

let networthPrices: { asOf: number; prices: Record<string, number> } | undefined;

function toNetworthPrices(map: PriceMap): Record<string, number> {
  if (networthPrices?.asOf !== map.asOf) {
    const prices = Object.fromEntries(
      Object.entries(map.entries)
        .filter(([key]) => !isStarredNpcPrice(key, map))
        .map(([key, { coins }]) => [key, coins])
    );
    fillPetPrices(prices);
    fillMidasPrices(prices);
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
    const rarity = getBoostedRarity(petData);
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

function getTopItems(networth: NetworthResult, items: ItemsResource) {
  const mostValuable = getPricedItems(networth)
    .toSorted((a, b) => b.price - a.price)
    .slice(0, TOP_ITEMS);

  return mostValuable.map((priced) => toNetworthItem(priced, items));
}

// The library skips empty museum slots, and sacks and essence with an amount of 0.
function countUnpricedItems(parsed: Items, unstacked: NetworthResult, items: ItemsResource) {
  const isSellable = (id: string) => id !== "SKYBLOCK_MENU" && !items.items[id]?.soulbound;

  const priceable = Object.values(parsed)
    .flat()
    .filter((item: APIData) => Object.keys(item).length > 0)
    .filter((item: APIData) => !("amount" in item) || item.amount > 0);
  const sellable = priceable.filter((item: APIData) =>
    isSellable(item.tag?.ExtraAttributes?.id ?? item.id)
  );
  const priced = getPricedItems(unstacked).filter(({ id }) => isSellable(id));

  return sellable.length - priced.length;
}

function getCategoryTotals({ types }: NetworthResult) {
  const totals: Record<string, number> = {};

  for (const [name, { total }] of Object.entries(types)) {
    totals[name] = total;
  }

  return totals;
}

async function getInventoryTotal(blob: APIData, prices: Record<string, number>) {
  // The item calculator throws on an item without ExtraAttributes.
  const items = decodeInventory(blob).filter(
    (item): item is APIData => item?.tag?.ExtraAttributes !== undefined
  );
  const priced = await Promise.all(
    items.map((item) =>
      new ItemNetworthCalculator(item).getNetworth({ prices, onlyNetworth: true })
    )
  );

  return add(...priced.map(({ price }) => Math.max(price, 0)));
}

async function getRiftTotals(member: APIData, prices: Record<string, number>) {
  const inventory = member.rift?.inventory?.inv_contents;
  const enderChest = member.rift?.inventory?.ender_chest_contents;
  const totals: Record<string, number> = {};

  if (inventory) totals.rift_inventory = await getInventoryTotal(inventory, prices);
  if (enderChest) totals.rift_ender_chest = await getInventoryTotal(enderChest, prices);

  return totals;
}

let networthItemsUpdated: number | undefined;

// Our patch stops the library fetching the items resource itself.
function setNetworthItems(resource: APIData) {
  if (networthItemsUpdated === resource.lastUpdated) return;
  setItems(resource.items);
  networthItemsUpdated = resource.lastUpdated;
}

async function readNetworth({ profile, member, museum, prices, rawItems }: SectionInput) {
  setNetworthItems(rawItems!);

  const parsed = (await parseItems(member, museum ?? {})) as Items;
  const calculator = ProfileNetworthCalculator.fromPreParsed(
    member,
    parsed,
    profile.banking?.balance ?? 0
  );

  return { parsed, calculator, options: { prices: toNetworthPrices(prices!) } };
}

export async function getNetworthTotals(input: SectionInput): Promise<NetworthTotals> {
  const { calculator, options } = await readNetworth(input);
  const total = await calculator.getNetworth({ ...options, onlyNetworth: true });
  const nonCosmetic = await calculator.getNonCosmeticNetworth({ ...options, onlyNetworth: true });

  return {
    total: total.networth,
    bank: total.bank,
    nonCosmetic: nonCosmetic.networth,
    noInventory: total.noInventory,
  };
}

const NETWORTH: Section<"networth"> = {
  needs: ["museum", "prices", "items"],
  async compute(input) {
    const { member, prices, items } = input;
    const { parsed, calculator, options } = await readNetworth(input);
    const [total, unstacked, nonCosmetic, riftTotals] = await Promise.all([
      calculator.getNetworth({ ...options, includeItemData: true }),
      calculator.getNetworth({ ...options, stackItems: false }),
      calculator.getNonCosmeticNetworth({ ...options, onlyNetworth: true }),
      getRiftTotals(member, options.prices),
    ]);

    return {
      total: total.networth,
      unsoulbound: total.unsoulboundNetworth,
      bank: total.bank,
      coins: add(total.purse, total.bank, total.personalBank),
      nonCosmetic: nonCosmetic.networth,
      noInventory: total.noInventory,
      pricesAsOf: prices!.asOf,
      categories: { ...getCategoryTotals(total), ...riftTotals },
      topItems: getTopItems(total, items!),
      unpricedCount: countUnpricedItems(parsed, unstacked, items!),
    };
  },
};

export const ALL_SECTIONS: { [K in SkyBlockSection]: Section<K> } = {
  ...SECTIONS,
  [NETWORTH_SECTION]: NETWORTH,
};
