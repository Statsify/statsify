/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { RARITIES, type ItemMatch, type ItemsResource, type PriceView } from "#types";
import { getPetLevel } from "#leveling";
import { getPetName } from "#data";
import { getPetTexture, getResourceTexture } from "#textures";
import { prettify, removeFormatting, romanNumeral, type APIData } from "@statsify/util";

const COLOR_HATS = [
  "PARTY_HAT_CRAB",
  "PARTY_HAT_CRAB_ANIMATED",
  "BALLOON_HAT_2024",
  "BALLOON_HAT_2025",
];

const RUNES = ["RUNE", "UNIQUE_RUNE"];

const PRICED_PET_LEVELS = [1, 100, 200];

const SKINNED = "_SKINNED_";

const PET_KEY = /^LVL_(\d+)_(VERY_SPECIAL|[A-Z]+)_(.+)$/;

const BOOK_KEY = /^ENCHANTMENT_(.+)_(\d{1,2})$/;

const FULL_CROWN = { coins: 1_000_000_000, key: "CROWN_OF_AVARICE_1B" };

export const MIDAS_WEAPONS: Record<string, { maxBid: number; key: string }> = {
  MIDAS_SWORD: { maxBid: 50_000_000, key: "MIDAS_SWORD_50M" },
  STARRED_MIDAS_SWORD: { maxBid: 250_000_000, key: "STARRED_MIDAS_SWORD_250M" },
  MIDAS_STAFF: { maxBid: 100_000_000, key: "MIDAS_STAFF_100M" },
  STARRED_MIDAS_STAFF: { maxBid: 500_000_000, key: "STARRED_MIDAS_STAFF_500M" },
};

// Pet keys use the API's tier, without Tier Boost.
export const petKey = (pet: APIData, level: number) =>
  `LVL_${level}_${pet.tier}_${pet.type}${pet.skin ? `${SKINNED}${pet.skin}` : ""}`;

function bookKey(attributes: APIData) {
  const enchantments = Object.entries(attributes.enchantments ?? {});

  if (enchantments.length !== 1) return undefined;

  const [[name, level]] = enchantments;

  return `ENCHANTMENT_${name.toUpperCase()}_${level}`;
}

function runeKey(attributes: APIData) {
  const [rune] = Object.entries(attributes.runes ?? {});

  if (!rune) return undefined;

  const [type, level] = rune;

  return `RUNE_${type.toUpperCase()}_${level}`;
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

  if (coins === 0) return "CROWN_OF_AVARICE";
  if (coins >= FULL_CROWN.coins) return FULL_CROWN.key;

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

export function listingKey(item: APIData): string | undefined {
  const attributes = item.tag?.ExtraAttributes;
  const pet = parsePetInfo(attributes);

  if (pet) {
    const { level } = getPetLevel(pet);
    return PRICED_PET_LEVELS.includes(level) ? petKey(pet, level) : undefined;
  }

  const id = attributes?.id;

  if (!id) return;

  if (id === "ENCHANTED_BOOK") return bookKey(attributes);
  if (RUNES.includes(id)) return runeKey(attributes);
  if (id === "NEW_YEAR_CAKE") return `NEW_YEAR_CAKE_${attributes.new_years_cake}`;
  if (id === "CROWN_OF_AVARICE") return crownKey(attributes);
  if (id in MIDAS_WEAPONS) return midasKey(id, attributes);
  if (attributes.skin) return `${id}${SKINNED}${attributes.skin}`;
  if (attributes.is_shiny) return `${id}_SHINY`;

  return hatKey(id, attributes) ?? editionKey(id, attributes) ?? id;
}

export function parsePetKey(key: string) {
  const [, level, tier, type] = PET_KEY.exec(key) ?? [];
  const rarity = RARITIES.find((candidate) => candidate === tier);

  if (!rarity || key.includes(SKINNED)) return;

  return { type, rarity, level: Number(level) };
}

type PetKey = NonNullable<ReturnType<typeof parsePetKey>>;

export const getPetKeyName = ({ type, rarity, level }: PetKey) =>
  `[Lvl ${level}] ${prettify(rarity)} ${getPetName(type)}`;

// "__proto__" typed into /price mustn't read the prototype.
export const getOwn = <T>(record: Record<string, T>, key: string) =>
  Object.hasOwn(record, key) ? record[key] : undefined;

function getItemName(key: string, { name, tier, category }: ItemsResource["items"][string]) {
  const plain = removeFormatting(name);

  if (key.startsWith("STARRED_")) return `${plain} ⚚`;
  if (category === "PET_ITEM" && tier) return `${plain} (${prettify(tier)})`;

  return plain;
}

export function describeKey(key: string, items: ItemsResource) {
  const item = getOwn(items.items, key);

  if (item) {
    return {
      id: key,
      name: getItemName(key, item),
      rarity: item.tier,
      texture: getResourceTexture(item),
    };
  }

  const book = BOOK_KEY.exec(key);

  if (book) {
    const [, enchantment, level] = book;
    const resource = items.items.ENCHANTED_BOOK;

    return {
      id: key,
      name: `${prettify(enchantment)} ${romanNumeral(Number(level))}`,
      texture: resource && getResourceTexture(resource),
    };
  }

  const pet = parsePetKey(key);

  if (!pet) return;

  return {
    id: key,
    name: getPetKeyName(pet),
    rarity: pet.rarity,
    texture: getPetTexture(pet.type, pet.rarity),
  };
}

export function labelVariants(name: string, keys: Pick<PriceView, "id" | "rarity">[]): ItemMatch[] {
  if (keys.length === 1) return [{ id: keys[0].id, name }];

  const rarities = new Set(keys.map(({ rarity }) => rarity));

  if (rarities.size === keys.length && !rarities.has(undefined)) {
    return keys.map(({ id, rarity }) => ({ id, name: `${name} (${prettify(rarity!)})` }));
  }

  const idWords = keys.map(({ id }) => id.split("_"));
  const isShared = (word: string) => idWords.every((words) => words.includes(word));

  return keys.map(({ id }) => {
    const ownWords = id.split("_").filter((word) => !isShared(word));

    if (ownWords.length === 0) return { id, name };

    return { id, name: `${name} (${prettify(ownWords.join("_"))})` };
  });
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

  const getNames = (name: string, keys: Parameters<typeof labelVariants>[1]) =>
    labelVariants(name, keys).map((match) => match.name);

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

  suite("parsePetKey", () => {
    it("should read a pet's level, rarity and type", () => {
      expect(parsePetKey("LVL_100_LEGENDARY_GOLDEN_DRAGON")).toEqual({
        type: "GOLDEN_DRAGON",
        rarity: "LEGENDARY",
        level: 100,
      });
      expect(parsePetKey("LVL_1_VERY_SPECIAL_GRIFFIN")?.rarity).toBe("VERY_SPECIAL");
    });

    it("should skip skinned pets and keys without a rarity", () => {
      expect(parsePetKey("LVL_100_LEGENDARY_REINDEER_SKINNED_REINDEER_AURORA")).toBeUndefined();
      expect(parsePetKey("LVL_1_SHINY_GRIFFIN")).toBeUndefined();
      expect(parsePetKey("HYPERION")).toBeUndefined();
    });
  });

  suite("labelVariants", () => {
    it("should keep a name only one key has", () => {
      expect(getNames("Apple", [{ id: "APPLE", rarity: "COMMON" }])).toEqual(["Apple"]);
    });

    it("should tell keys apart by rarity", () => {
      expect(
        getNames("Salmon Helmet", [
          { id: "SALMON_HELMET_NEW", rarity: "RARE" },
          { id: "SALMON_HELMET", rarity: "EPIC" },
        ])
      ).toEqual(["Salmon Helmet (Rare)", "Salmon Helmet (Epic)"]);
    });

    it("should tell keys apart by the words their ids don't share", () => {
      expect(
        getNames("Melon", [
          { id: "MELON_BLOCK", rarity: "COMMON" },
          { id: "BUILDER_MELON", rarity: "COMMON" },
        ])
      ).toEqual(["Melon (Block)", "Melon (Builder)"]);
    });

    it("should keep the plain name for a key with no words of its own", () => {
      expect(
        getNames("Melon", [
          { id: "MELON", rarity: "COMMON" },
          { id: "MELON_BLOCK", rarity: "COMMON" },
        ])
      ).toEqual(["Melon", "Melon (Block)"]);
    });
  });
}
