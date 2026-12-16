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
import { boostedRarity } from "#leveling";
import { decodeInventory } from "#nbt";
import { getItemTexture, getPetTexture, getResourceTexture } from "#textures";
import { normalizeItemText } from "#lore";
import type { APIData } from "@statsify/util";
import type { ItemTexture, ItemsResource, PriceMap } from "#types";
import {
  NETWORTH_SECTION,
  SECTIONS,
  type Section,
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

const RIFT_INVENTORIES = {
  rift_inventory: "inv_contents",
  rift_ender_chest: "ender_chest_contents",
} as const;

async function getRiftTotals(member: APIData, prices: Record<string, number>) {
  const rift = member.rift?.inventory ?? {};
  const options = { prices, onlyNetworth: true };

  return Promise.all(
    Object.entries(RIFT_INVENTORIES)
      .filter(([, key]) => rift[key])
      .map(async ([category, key]) => {
        const priced = await Promise.all(
          decodeInventory(rift[key])
            // The item calculator throws on an item without ExtraAttributes.
            .filter((item): item is APIData => item?.tag?.ExtraAttributes !== undefined)
            .map((item) => new ItemNetworthCalculator(item).getNetworth(options))
        );
        return [category, add(...priced.map(({ price }) => Math.max(price, 0)))] as const;
      })
  );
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
    const options = { prices: toNetworthPrices(prices!) };
    const [total, unstacked, nonCosmetic, rift] = await Promise.all([
      calculator.getNetworth({ ...options, includeItemData: true }),
      calculator.getNetworth({ ...options, stackItems: false }),
      calculator.getNonCosmeticNetworth({ ...options, onlyNetworth: true }),
      getRiftTotals(member, options.prices),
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
      categories: Object.fromEntries([
        ...Object.entries(total.types).map(([name, category]) => [name, category.total]),
        ...rift,
      ]),
      topItems: getPricedItems(total)
        .toSorted((a, b) => b.price - a.price)
        .slice(0, TOP_ITEMS)
        .map((priced) => toNetworthItem(priced, items!)),
      unpricedCount: priceable.length - getPricedItems(unstacked).length,
    };
  },
};

export const ALL_SECTIONS: { [K in SkyBlockSection]: Section<K> } = {
  ...SECTIONS,
  [NETWORTH_SECTION]: NETWORTH,
};
