/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeInventory } from "#nbt";
import { getPetLevel } from "#leveling";
import type { Bazaar, ItemsResource, PriceEntry, PriceMap } from "#types";
import type { APIData } from "@statsify/util";

const COLOR_HATS = [
  "PARTY_HAT_CRAB",
  "PARTY_HAT_CRAB_ANIMATED",
  "BALLOON_HAT_2024",
  "BALLOON_HAT_2025",
];

const RUNES = ["RUNE", "UNIQUE_RUNE"];

const PRICED_PET_LEVELS = [1, 100, 200] as const;

const SKINNED = "_SKINNED_";

const CROWNS = ["CROWN_OF_AVARICE", "CROWN_OF_AVARICE_1B"] as const;

const MIDAS_WEAPONS: Record<string, { maxBid: number; key: string }> = {
  MIDAS_SWORD: { maxBid: 50_000_000, key: "MIDAS_SWORD_50M" },
  STARRED_MIDAS_SWORD: { maxBid: 250_000_000, key: "STARRED_MIDAS_SWORD_250M" },
  MIDAS_STAFF: { maxBid: 100_000_000, key: "MIDAS_STAFF_100M" },
  STARRED_MIDAS_STAFF: { maxBid: 500_000_000, key: "STARRED_MIDAS_STAFF_500M" },
};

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

// Pet keys use the API's tier, without Tier Boost.
const petKey = (pet: APIData, level: number) =>
  `LVL_${level}_${pet.tier}_${pet.type}${pet.skin ? `${SKINNED}${pet.skin}` : ""}`;

const bookKeys = (attributes: APIData) =>
  Object.entries(attributes.enchantments ?? {}).map(
    ([name, level]) => `ENCHANTMENT_${name.toUpperCase()}_${level}`
  );

function runeKey(attributes: APIData) {
  const [rune] = Object.entries(attributes.runes ?? {});
  return rune && `RUNE_${rune[0]}_${rune[1]}`.toUpperCase();
}

function hatKey(id: string, attributes: APIData) {
  if (COLOR_HATS.includes(id) && attributes.party_hat_color) {
    return `${id}_${attributes.party_hat_color.toUpperCase()}`;
  }

  if (id === "PARTY_HAT_SLOTH" && attributes.party_hat_emoji) {
    return `${id}_${attributes.party_hat_emoji.toUpperCase()}`;
  }

  return undefined;
}

function editionKey(id: string, attributes: APIData) {
  const editioned = id === "DCTR_SPACE_HELM" || id === "ANCIENT_ELEVATOR";
  if (editioned && attributes.edition !== undefined) return `${id}_EDITIONED`;
  if (id === "CREATIVE_MIND" && attributes.edition === undefined) {
    return "CREATIVE_MIND_UNEDITIONED";
  }

  return undefined;
}

function crownKey(attributes: APIData) {
  // collected_coins is an NBT long, and Number() turns it into a plain number.
  const coins = Number(attributes.collected_coins ?? 0);
  if (coins === 0) return CROWNS[0];
  if (coins >= 1_000_000_000) return CROWNS[1];
  return undefined;
}

function midasKey(id: string, attributes: APIData) {
  const { maxBid, key } = MIDAS_WEAPONS[id];
  const paid = Number(attributes.winning_bid ?? 0) + Number(attributes.additional_coins ?? 0);
  return paid >= maxBid ? key : id;
}

function parsePetInfo(attributes: APIData | undefined): APIData | undefined {
  if (typeof attributes?.petInfo !== "string") return;
  return JSON.parse(attributes.petInfo);
}

function listingKey(item: APIData): string | undefined {
  const attributes = item.tag?.ExtraAttributes;
  const pet = parsePetInfo(attributes);
  if (pet) {
    const { level } = getPetLevel(pet);
    const priced = PRICED_PET_LEVELS.some((candidate) => candidate === level);
    return priced ? petKey(pet, level) : undefined;
  }

  const id = attributes?.id;
  if (!id) return;

  if (id === "ENCHANTED_BOOK") {
    const books = bookKeys(attributes);
    return books.length === 1 ? books[0] : undefined;
  }

  if (RUNES.includes(id)) return runeKey(attributes);
  if (id === "NEW_YEAR_CAKE") return `NEW_YEAR_CAKE_${attributes.new_years_cake}`;
  if (id === "CROWN_OF_AVARICE") return crownKey(attributes);
  if (id in MIDAS_WEAPONS) return midasKey(id, attributes);
  if (attributes.skin) return `${id}${SKINNED}${attributes.skin}`;
  if (attributes.is_shiny) return `${id}_SHINY`;
  return hatKey(id, attributes) ?? editionKey(id, attributes) ?? id;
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
  const entries: Record<string, PriceEntry> = {};
  for (const [key, prices] of bins) {
    if (prices.length < MIN_BIN_LISTINGS) continue;
    entries[key] = { coins: getBinPrice(prices), source: "bin", listings: prices.length };
  }

  for (const [id, { sellPrice, buyPrice }] of Object.entries(bazaar)) {
    if (sellPrice <= 0) continue;
    const coins = Math.max(sellPrice, items.items[id]?.npcPrice ?? 0);
    entries[id] = { coins, source: "bazaar", buy: buyPrice };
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

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const skull = { id: 397, Count: 1, Damage: 3 };
  const item = (id: string, attributes: Record<string, unknown> = {}) => ({
    ...skull,
    tag: { ExtraAttributes: { id, ...attributes } },
  });

  const pet = (type: string, tier: string, exp: number, skin?: string) =>
    item("PET", {
      petInfo: JSON.stringify({ type, tier, exp, active: false, skin }),
    });

  suite("listingKey", () => {
    it("should key an item by its id", () => {
      expect(listingKey(item("GOBLIN_CHESTPLATE"))).toBe("GOBLIN_CHESTPLATE");
      expect(listingKey(skull)).toBeUndefined();
    });

    it("should key a pet only at a priced level", () => {
      expect(listingKey(pet("GRIFFIN", "COMMON", 0))).toBe("LVL_1_COMMON_GRIFFIN");
      expect(listingKey(pet("REINDEER", "LEGENDARY", 30_000_000, "REINDEER_AURORA"))).toBe(
        "LVL_100_LEGENDARY_REINDEER_SKINNED_REINDEER_AURORA"
      );
      expect(listingKey(pet("ROSE_DRAGON", "LEGENDARY", 1e12))).toBe(
        "LVL_200_LEGENDARY_ROSE_DRAGON"
      );
      expect(listingKey(pet("GRIFFIN", "LEGENDARY", 1_000_000))).toBeUndefined();
    });

    it("should key a book only with one enchantment", () => {
      const wise = { enchantments: { ultimate_wise: 5 } };
      expect(listingKey(item("ENCHANTED_BOOK", wise))).toBe("ENCHANTMENT_ULTIMATE_WISE_5");

      const both = { enchantments: { sharpness: 5, smite: 5 } };
      expect(listingKey(item("ENCHANTED_BOOK", both))).toBeUndefined();
    });

    it("should key runes and cakes by their value", () => {
      expect(listingKey(item("UNIQUE_RUNE", { runes: { FLOWER_CARPET: 3 } }))).toBe(
        "RUNE_FLOWER_CARPET_3"
      );
      expect(listingKey(item("NEW_YEAR_CAKE", { new_years_cake: 522 }))).toBe("NEW_YEAR_CAKE_522");
    });

    it("should key hats and editions by their variant", () => {
      const pink = { party_hat_color: "pink" };
      expect(listingKey(item("BALLOON_HAT_2024", pink))).toBe("BALLOON_HAT_2024_PINK");

      const flushed = { party_hat_emoji: "flushed" };
      expect(listingKey(item("PARTY_HAT_SLOTH", flushed))).toBe("PARTY_HAT_SLOTH_FLUSHED");

      const green = { party_hat_color: "green" };
      expect(listingKey(item("CAKE_HAT_2026", green))).toBe("CAKE_HAT_2026");
      expect(listingKey(item("DCTR_SPACE_HELM", { edition: 12 }))).toBe(
        "DCTR_SPACE_HELM_EDITIONED"
      );
      expect(listingKey(item("CREATIVE_MIND"))).toBe("CREATIVE_MIND_UNEDITIONED");
    });

    it("should key a crown only at 0 or 1B coins", () => {
      expect(listingKey(item("CROWN_OF_AVARICE"))).toBe("CROWN_OF_AVARICE");

      const some = { collected_coins: 5_000_000 };
      expect(listingKey(item("CROWN_OF_AVARICE", some))).toBeUndefined();

      const full = { collected_coins: 2_000_000_000 };
      expect(listingKey(item("CROWN_OF_AVARICE", full))).toBe("CROWN_OF_AVARICE_1B");
    });

    it("should key a Midas weapon at its max bid", () => {
      const max = { winning_bid: 250_000_000 };
      expect(listingKey(item("STARRED_MIDAS_SWORD", max))).toBe("STARRED_MIDAS_SWORD_250M");

      const low = { winning_bid: 12_390_000 };
      expect(listingKey(item("MIDAS_SWORD", low))).toBe("MIDAS_SWORD");
    });

    it("should key skinned and shiny items", () => {
      const skin = { skin: "WITHER_HELMET_X" };
      expect(listingKey(item("WITHER_HELMET", skin))).toBe("WITHER_HELMET_SKINNED_WITHER_HELMET_X");
      expect(listingKey(item("POWER_WITHER_CHESTPLATE", { is_shiny: 1 }))).toBe(
        "POWER_WITHER_CHESTPLATE_SHINY"
      );
    });
  });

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
        ["ENCHANTED_DIAMOND", [5]],
      ]);
      const status = { buyMovingWeek: 1, sellMovingWeek: 1 };
      const bazaar: Bazaar = {
        ENCHANTED_DIAMOND: { sellPrice: 1700, buyPrice: 2000, ...status },
        LOW_BID: { sellPrice: 10, buyPrice: 2000, ...status },
        UNSOLD: { sellPrice: 0, buyPrice: 0, ...status },
      };
      const items: ItemsResource = {
        items: {
          ARROW: { name: "Arrow", material: "ARROW", npcPrice: 2 },
          HYPERION: { name: "Hyperion", material: "IRON_SWORD", npcPrice: 100 },
          LOW_BID: { name: "Low Bid", material: "STONE", npcPrice: 50 },
        },
      };

      expect(getPriceEntries(bins, bazaar, items)).toEqual({
        TERMINATOR: { coins: 500, source: "bin", listings: 2 },
        HYPERION: { coins: 100, source: "npc" },
        ENCHANTED_DIAMOND: { coins: 1700, source: "bazaar", buy: 2000 },
        LOW_BID: { coins: 50, source: "bazaar", buy: 2000 },
        ARROW: { coins: 2, source: "npc" },
      });
    });
  });
}
