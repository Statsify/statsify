/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  RARITIES,
  type ItemRequirement,
  type ItemView,
  type ItemsResource,
  type Rarity,
  type Slots,
} from "#types";
import { decodeInventory } from "#nbt";
import { getItemTexture, resourceTexture, skinHash } from "#textures";
import { RARITY_COLORS } from "./display.ts";
import { normalizeItemText } from "#lore";
import { removeFormatting, type APIData } from "@statsify/util";

const RARITY_NAMES = new Map<string, Rarity>([
  ...RARITIES.map((rarity) => [rarity.replace("_", " "), rarity] as const),
  // Jerry's cosmetics call Legendary "LEGENJERRY".
  ["LEGENJERRY", "LEGENDARY"],
]);

const RARITY_LINE = new RegExp(`^(?:SHINY )?(${[...RARITY_NAMES.keys()].join("|")})\\b`);

function getLoreRarity(lore: string[]): Rarity | undefined {
  const name = RARITY_LINE.exec(removeFormatting(lore.at(-1) ?? "").trim())?.[1];
  return name === undefined ? undefined : RARITY_NAMES.get(name);
}

// The decode leaves an NBT long as [high, low], with the low half signed.
function nbtNumber(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (Array.isArray(value) && value.length === 2 && value.every(Number.isInteger))
    return value[0] * 2 ** 32 + (value[1] >>> 0);
  return undefined;
}

const COUNTERS = ["runic_kills", "thunder_charge"] as const;

// A slot named for one gem holds its quality, while COMBAT_0 names its gem
// in COMBAT_0_gem.
function countPerfectGems(slots: APIData | undefined) {
  if (!slots || typeof slots !== "object") return 0;

  return Object.entries(slots).filter(([key, value]) => {
    if (key === "unlocked_slots" || key.endsWith("_gem")) return false;
    const quality = typeof value === "string" ? value : value?.quality;
    return quality === "PERFECT";
  }).length;
}

function getItemDetails(attributes: APIData) {
  const counters: Record<string, number> = {};
  for (const key of COUNTERS) {
    const value = nbtNumber(attributes[key]);
    if (value !== undefined) counters[key] = Math.floor(value);
  }
  const perfectGems = countPerfectGems(attributes.gems);

  return {
    reforge: attributes.modifier,
    recombobulated: attributes.rarity_upgrades > 0,
    enrichment: attributes.talisman_enrichment,
    perfectGems: perfectGems > 0 ? perfectGems : undefined,
    counters: Object.keys(counters).length > 0 ? counters : undefined,
  };
}

export function toItemView(item: APIData): ItemView {
  const attributes = item.tag?.ExtraAttributes ?? {};
  const id = attributes.id ?? `minecraft:${item.id}:${item.Damage}`;
  const lore = (item.tag?.display?.Lore ?? []).map(normalizeItemText);

  return {
    id,
    name: normalizeItemText(item.tag?.display?.Name ?? id),
    lore,
    rarity: getLoreRarity(lore),
    texture: getItemTexture(item),
    ...getItemDetails(attributes),
  };
}

// A toolkit's tool has no name or lore.
export function toToolkitItemView(attributes: APIData, items: ItemsResource): ItemView | null {
  const resource = attributes.id ? items.items[attributes.id] : undefined;
  const texture = resource && resourceTexture(resource);
  if (!attributes.id || !resource || !texture) return null;

  const rarity =
    resource.tier &&
    RARITIES[RARITIES.indexOf(resource.tier) + (attributes.rarity_upgrades ? 1 : 0)];

  return {
    id: attributes.id,
    name: rarity ? `${RARITY_COLORS[rarity]}${resource.name}` : resource.name,
    lore: [],
    rarity,
    texture,
    ...getItemDetails(attributes),
  };
}

export function decodeSlots(blob: APIData): Slots {
  return decodeInventory(blob).map((item) => item && toItemView(item));
}

const CHECKED_REQUIREMENTS = ["SLAYER", "HEART_OF_THE_MOUNTAIN"];

const toItemRequirement = ({ type, slayer_boss_type, level, tier }: APIData): ItemRequirement =>
  type === "SLAYER" ? { type, boss: slayer_boss_type, level } : { type, tier };

export function parseItemsResource(raw: APIData): ItemsResource {
  // The museum keeps an armor set under the set's key, which its pieces name.
  const museum: ItemsResource["museum"] = {};
  for (const { id, museum_data: data } of raw.items) {
    if (!data?.category) continue;

    const { category, parent } = data;
    if (data.donation_xp !== undefined) {
      museum[id] = { category, xp: data.donation_xp, upgrade: parent?.[id] };
    }

    // Sponge's equipment gives a point less than its armor, with no upgrade.
    for (const [set, xp] of Object.entries<number>(data.armor_set_donation_xp ?? {})) {
      const seen = museum[set];
      museum[set] = {
        category,
        xp: Math.max(xp, seen?.xp ?? 0),
        upgrade: parent?.[set] ?? seen?.upgrade,
      };
    }
  }

  return {
    museum,
    items: Object.fromEntries(
      raw.items.map(
        ({
          id,
          name,
          material,
          durability,
          // The resource leaves COMMON out and still calls DIVINE SUPREME.
          tier = "COMMON",
          category,
          requirements,
          color,
          skin,
          item_model,
          origin,
          rift_transferrable,
          npc_sell_price,
          generator,
          generator_tier,
        }: APIData) => [
          id,
          {
            name,
            material,
            durability,
            tier: tier === "SUPREME" ? "DIVINE" : RARITIES.find((rarity) => rarity === tier),
            category,
            requirements: requirements
              ?.filter(({ type }: APIData) => CHECKED_REQUIREMENTS.includes(type))
              .map(toItemRequirement),
            color,
            skin: skin && skinHash(skin.value),
            model: item_model,
            riftOnly: origin === "RIFT" && !rift_transferrable ? true : undefined,
            npcPrice: npc_sell_price,
            generator,
            generatorTier: generator_tier,
          },
        ]
      )
    ),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getLoreRarity", () => {
    it("should read the last lore line", () => {
      expect(getLoreRarity(["§7Stuff", "§6§lLEGENDARY DUNGEON BOOTS"])).toBe("LEGENDARY");
      expect(getLoreRarity(["§a§lUNCOMMON"])).toBe("UNCOMMON");
      expect(getLoreRarity(["§c§lVERY SPECIAL HATCESSORY"])).toBe("VERY_SPECIAL");
    });

    it("should read a recombobulated or shiny line", () => {
      expect(getLoreRarity(["§d§l§r §d§lMYTHIC ACCESSORY §r§d§l"])).toBe("MYTHIC");
      expect(getLoreRarity(["§d§l§r §d§lSHINY MYTHIC DUNGEON SWORD §r§d§l"])).toBe("MYTHIC");
    });

    it("should skip lore with no rarity", () => {
      expect(getLoreRarity(["§7A rare find"])).toBeUndefined();
      expect(getLoreRarity([])).toBeUndefined();
    });
  });

  suite("countPerfectGems", () => {
    it("should count a gem slot's quality and a mixed slot's", () => {
      expect(
        countPerfectGems({
          unlocked_slots: ["JADE_0", "COMBAT_0", "COMBAT_1"],
          RUBY_0: "FINE",
          JADE_0: { uuid: "x", quality: "PERFECT" },
          COMBAT_0: "PERFECT",
          COMBAT_0_gem: "SAPPHIRE",
        })
      ).toBe(2);
    });

    it("should skip unlocked slots with nothing in them", () => {
      expect(countPerfectGems({ unlocked_slots: ["RUBY_0"] })).toBe(0);
    });
  });

  suite("nbtNumber", () => {
    it("should join a long's halves", () => {
      expect(nbtNumber([0, 7])).toBe(7);
      expect(nbtNumber([0, -1])).toBe(2 ** 32 - 1);
      expect(nbtNumber([406, -2_051_689_472])).toBe(1_746_000_000_000);
    });

    it("should keep an int and skip anything else", () => {
      expect(nbtNumber(5)).toBe(5);
      expect(nbtNumber("5")).toBeUndefined();
    });
  });

  suite("parseItemsResource", () => {
    it("should keep an armor set's most XP and its upgrade, in either order", () => {
      const belt = {
        id: "SPONGE_BELT",
        name: "",
        material: "",
        museum_data: {
          category: "FISHING",
          armor_set_donation_xp: { SPONGE: 5 },
        },
      };
      const helmet = {
        id: "SPONGE_HELMET",
        name: "",
        material: "",
        museum_data: {
          category: "FISHING",
          armor_set_donation_xp: { SPONGE: 6 },
          parent: { SPONGE: "SHARK_SCALE" },
        },
      };
      const sponge = { category: "FISHING", xp: 6, upgrade: "SHARK_SCALE" };

      for (const items of [
        [belt, helmet],
        [helmet, belt],
      ]) {
        expect(parseItemsResource({ lastUpdated: 0, items }).museum.SPONGE).toEqual(sponge);
      }
    });
  });
}
