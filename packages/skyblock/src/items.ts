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
} from "#types";
import { getItemTexture, getSkinHash } from "#textures";
import { normalizeItemText } from "#lore";
import { removeFormatting, type APIData } from "@statsify/util";

const RARITY_NAMES = RARITIES.map((rarity) => rarity.replace("_", " "));

// Recombobulated items open the rarity line with an obfuscated "a".
const RARITY_LINE = new RegExp(`^(?:a )?(?:SHINY )?(${RARITY_NAMES.join("|")})\\b`);

function getLoreRarity(lore: string[]): Rarity | undefined {
  const rarity = RARITY_LINE.exec(removeFormatting(lore.at(-1) ?? "").trim())?.[1];
  return rarity?.replace(" ", "_") as Rarity | undefined;
}

export function toItemView(item: APIData): ItemView {
  const attributes = item.tag?.ExtraAttributes ?? {};
  const id = attributes.id ?? `minecraft:${item.id}:${item.Damage}`;
  const lore = item.tag?.display?.Lore ?? [];

  return {
    id,
    name: normalizeItemText(item.tag?.display?.Name ?? id),
    rarity: getLoreRarity(lore),
    texture: getItemTexture(item),
    enrichment: attributes.talisman_enrichment,
  };
}

// The resource writes some names like "%%red%%Volcanic Rock".
const COLOR_MARKUP = /%%\w+%%/g;

const CHECKED_REQUIREMENTS = ["SLAYER", "HEART_OF_THE_MOUNTAIN"];

const toItemRequirement = ({ type, slayer_boss_type, level, tier }: APIData): ItemRequirement =>
  type === "SLAYER" ? { type, boss: slayer_boss_type, level } : { type, tier };

export function parseItemsResource(raw: APIData): ItemsResource {
  const items: ItemsResource["items"] = {};

  for (const item of raw.items) {
    // The resource leaves COMMON out and still calls DIVINE SUPREME.
    const tier = item.tier ?? "COMMON";

    items[item.id] = {
      name: item.name.replaceAll(COLOR_MARKUP, ""),
      material: item.material,
      durability: item.durability,
      tier: tier === "SUPREME" ? "DIVINE" : RARITIES.find((rarity) => rarity === tier),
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
}
