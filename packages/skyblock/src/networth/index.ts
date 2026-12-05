/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type Item,
  type Items,
  ProfileNetworthCalculator,
  parseItems,
  setItems,
} from "skyhelper-networth";
import { add } from "@statsify/math";
import { boostedRarity } from "#leveling";
import { lookupKeys } from "#price-keys";
import { getItemTexture, getPetTexture, resourceTexture } from "#textures";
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

export const ALL_SECTIONS: { [K in SkyBlockSection]: Section<K> } = {
  ...SECTIONS,
  [NETWORTH_SECTION]: NETWORTH,
};
