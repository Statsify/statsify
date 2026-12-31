/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  RARITIES,
  isRarity,
  type ItemRequirement,
  type ItemView,
  type ItemsResource,
  type Rarity,
} from "#types";
import { getItemTexture, getSkinHash } from "#textures";
import { decodeInventory } from "#nbt";
import { removeFormatting, type APIData } from "@statsify/util";
import { setImmediate } from "node:timers/promises";

const RARITY_NAMES = RARITIES.map((rarity) => rarity.replace("_", " "));

// Recombobulated items open the rarity line with an obfuscated "a".
const RARITY_LINE = new RegExp(`^(?:a )?(?:SHINY )?(${RARITY_NAMES.join("|")})\\b`);

function getLoreRarity(lore: string[]): Rarity | undefined {
  const rarity = RARITY_LINE.exec(removeFormatting(lore.at(-1) ?? "").trim())?.[1];
  return rarity?.replace(" ", "_") as Rarity | undefined;
}

// A slot named for one gem holds its quality, while COMBAT_0 names its gem
// in COMBAT_0_gem.
export function countPerfectGems(slots: APIData = {}) {
  return Object.entries<APIData>(slots).filter(([key, value]) => {
    if (key === "unlocked_slots" || key.endsWith("_gem")) return false;
    const quality = typeof value === "string" ? value : value?.quality;
    return quality === "PERFECT";
  }).length;
}

export function toItemView(item: APIData): ItemView {
  const attributes = item.tag?.ExtraAttributes ?? {};
  const id = attributes.id ?? `minecraft:${item.id}:${item.Damage}`;
  const lore = item.tag?.display?.Lore ?? [];

  return {
    id,
    rarity: getLoreRarity(lore),
    texture: getItemTexture(item),
    enrichment: attributes.talisman_enrichment,
  };
}

export async function* decodeContainers({ inventory }: APIData) {
  const blobs = [
    inventory?.inv_contents,
    inventory?.ender_chest_contents,
    ...Object.values(inventory?.backpack_contents ?? {}),
    inventory?.personal_vault_contents,
  ];

  for (const blob of blobs) {
    if (!blob) continue;

    // oxlint-disable-next-line no-await-in-loop -- decodes one blob per turn of the event loop
    await setImmediate();

    for (const item of decodeInventory(blob)) {
      if (item) yield item;
    }
  }
}

// The resource writes some names like "%%red%%Volcanic Rock".
const COLOR_MARKUP = /%%\w+%%/g;

const CHECKED_REQUIREMENTS = ["SLAYER", "HEART_OF_THE_MOUNTAIN"];

const toItemRequirement = ({ type, slayer_boss_type, level, tier }: APIData): ItemRequirement =>
  type === "SLAYER" ? { type, boss: slayer_boss_type, level } : { type, tier };

// The resource leaves COMMON out and still calls DIVINE SUPREME.
function getTier({ tier: listed = "COMMON" }: APIData) {
  const tier: string = listed === "SUPREME" ? "DIVINE" : listed;
  return isRarity(tier) ? tier : undefined;
}

export function parseItemsResource(raw: APIData): ItemsResource {
  const items: ItemsResource["items"] = {};

  for (const item of raw.items) {
    items[item.id] = {
      name: item.name.replaceAll(COLOR_MARKUP, ""),
      material: item.material,
      durability: item.durability,
      tier: getTier(item),
      category: item.category,
      requirements: item.requirements
        ?.filter(({ type }: APIData) => CHECKED_REQUIREMENTS.includes(type))
        .map(toItemRequirement),
      color: item.color,
      skin: item.skin && getSkinHash(item.skin.value),
      riftOnly: item.origin === "RIFT" && !item.rift_transferrable ? true : undefined,
      soulbound: item.soulbound ? true : undefined,
      // Hypixel sends 0 for some items that can't be sold to an NPC.
      npcPrice: item.npc_sell_price || undefined,
    };
  }

  return { items };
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
      expect(getLoreRarity(["§d§l§ka§r §d§lMYTHIC ACCESSORY §d§l§ka"])).toBe("MYTHIC");
      expect(getLoreRarity(["§d§l§ka§r §d§lSHINY MYTHIC DUNGEON SWORD §d§l§ka"])).toBe("MYTHIC");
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
}
