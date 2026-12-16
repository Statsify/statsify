/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeInventory } from "#nbt";
import { describeKey, getOwn, listingKey } from "#price-keys";
import type { Bazaar, ItemsResource, PriceEntry, PriceMap, PriceView } from "#types";
import type { APIData } from "@statsify/util";

export function parseBazaar(raw: APIData): Bazaar {
  return Object.fromEntries(
    Object.entries<APIData>(raw.products).map(
      ([id, { buy_summary, sell_summary, quick_status }]) => [
        id,
        {
          instantBuy: buy_summary[0]?.pricePerUnit,
          instantSell: sell_summary[0]?.pricePerUnit,
          buyPrice: quick_status.buyPrice,
          sellPrice: quick_status.sellPrice,
          buyMovingWeek: quick_status.buyMovingWeek,
          sellMovingWeek: quick_status.sellMovingWeek,
        },
      ]
    )
  );
}

const UNREADABLE_ITEM_ERRORS = ["Z_BUF_ERROR", "Z_DATA_ERROR", "PartialReadError"];

function toListing(auction: APIData) {
  let item: APIData | null;
  try {
    [item] = decodeInventory(auction.item_bytes);
  } catch (error) {
    const { code, name } = error as NodeJS.ErrnoException;
    if (UNREADABLE_ITEM_ERRORS.includes(code ?? name)) return;
    throw error;
  }

  if (!item) return;
  const key = listingKey(item);
  return key ? { key, count: item.Count } : undefined;
}

const MIN_BIN_LISTINGS = 2;

function getBinPrice(prices: number[]) {
  const [lowest, second, third] = prices.toSorted((a, b) => a - b);
  if (third === undefined || lowest >= second / 2) return lowest;
  return third <= second * 2 ? second : lowest;
}

function getPriceEntries(bins: Map<string, number[]>, bazaar: Bazaar, items: ItemsResource) {
  const atLeastNpc = (id: string, coins: number) => Math.max(coins, items.items[id]?.npcPrice ?? 0);

  const entries: Record<string, PriceEntry> = {};
  for (const [key, prices] of bins) {
    if (prices.length < MIN_BIN_LISTINGS) continue;
    const coins = atLeastNpc(key, getBinPrice(prices));
    entries[key] = { coins, source: "bin", listings: prices.length };
  }

  for (const [id, { sellPrice, buyPrice }] of Object.entries(bazaar)) {
    if (sellPrice <= 0) continue;
    entries[id] = { coins: atLeastNpc(id, sellPrice), source: "bazaar", buy: buyPrice };
  }

  for (const [id, { npcPrice }] of Object.entries(items.items)) {
    if (npcPrice && !entries[id]) entries[id] = { coins: npcPrice, source: "npc" };
  }

  return entries;
}

export async function buildPriceMap(
  pages: AsyncIterable<APIData>,
  bazaar: Bazaar,
  items: ItemsResource
): Promise<PriceMap> {
  const seen = new Set<string>();
  const bins = new Map<string, number[]>();
  let asOf: number | undefined;

  for await (const page of pages) {
    asOf ??= page.lastUpdated;

    // One auction can show up on two pages when they shift during a pull.
    for (const auction of page.auctions) {
      if (!auction.bin || seen.has(auction.uuid)) continue;
      seen.add(auction.uuid);

      const listing = toListing(auction);
      if (!listing) continue;

      const prices = bins.get(listing.key) ?? [];
      prices.push(auction.starting_bid / listing.count);
      bins.set(listing.key, prices);
    }
  }

  if (asOf === undefined) throw new Error("the auction pull had no pages");
  return { asOf, entries: getPriceEntries(bins, bazaar, items) };
}

export function toPriceView(
  id: string,
  map: PriceMap,
  bazaar: Bazaar,
  items: ItemsResource
): PriceView | undefined {
  const described = describeKey(id, items);
  const entry = getOwn(map.entries, id);
  const lowestBin =
    entry?.source === "bin" ? { coins: entry.coins, listings: entry.listings } : undefined;
  const product = getOwn(bazaar, id);
  const npc = getOwn(items.items, id)?.npcPrice;
  if (!described || !(product || lowestBin || npc)) return;

  return { ...described, bazaar: product, lowestBin, npc, asOf: map.asOf };
}

export function getItemCost(entry?: PriceEntry): number | undefined {
  if (entry?.source === "bin") return entry.coins;
  if (entry?.source === "bazaar" && entry.buy > 0) return entry.buy;

  return undefined;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getBinPrice", () => {
    it("should skip a low outlier only when a third backs the second", () => {
      expect(getBinPrice([1, 950, 900])).toBe(900);
      expect(getBinPrice([1, 900, 5000])).toBe(1);
      expect(getBinPrice([1, 900])).toBe(1);
      expect(getBinPrice([500, 900, 950])).toBe(500);
    });
  });

  suite("getPriceEntries", () => {
    it("should take the bazaar over two or more BINs, never under the NPC price", () => {
      const bins = new Map([
        ["HYPERION", [900]],
        ["TERMINATOR", [600, 500]],
        ["HILT_OF_REVELATIONS", [129_999, 140_000]],
        ["ENCHANTED_DIAMOND", [5]],
      ]);
      const status = { buyMovingWeek: 1, sellMovingWeek: 1 };
      const bazaar: Bazaar = {
        ENCHANTED_DIAMOND: { sellPrice: 1700, buyPrice: 2000, ...status },
        LOW_BID: { sellPrice: 10, buyPrice: 2000, ...status },
        UNSOLD: { sellPrice: 0, buyPrice: 0, ...status },
      };
      const items: ItemsResource = {
        museum: {},
        items: {
          ARROW: { name: "Arrow", material: "ARROW", npcPrice: 2 },
          HYPERION: { name: "Hyperion", material: "IRON_SWORD", npcPrice: 100 },
          HILT_OF_REVELATIONS: {
            name: "Hilt of Revelations",
            material: "STICK",
            npcPrice: 150_000,
          },
          LOW_BID: { name: "Low Bid", material: "STONE", npcPrice: 50 },
        },
      };

      expect(getPriceEntries(bins, bazaar, items)).toEqual({
        TERMINATOR: { coins: 500, source: "bin", listings: 2 },
        HILT_OF_REVELATIONS: { coins: 150_000, source: "bin", listings: 2 },
        HYPERION: { coins: 100, source: "npc" },
        ENCHANTED_DIAMOND: { coins: 1700, source: "bazaar", buy: 2000 },
        LOW_BID: { coins: 50, source: "bazaar", buy: 2000 },
        ARROW: { coins: 2, source: "npc" },
      });
    });
  });
}
