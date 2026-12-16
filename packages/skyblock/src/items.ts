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
import { getItemTexture, skinHash } from "#textures";
import { decodeInventory } from "#nbt";
import { normalizeItemText } from "#lore";
import { removeFormatting, type APIData } from "@statsify/util";
import { setImmediate } from "node:timers/promises";

const RARITY_NAMES = new Map<string, Rarity>([
  ...RARITIES.map((rarity) => [rarity.replace("_", " "), rarity] as const),
  // Jerry's cosmetics call Legendary "LEGENJERRY".
  ["LEGENJERRY", "LEGENDARY"],
]);

const RARITY_LINE = new RegExp(`^(?:SHINY )?(${[...RARITY_NAMES.keys()].join("|")})\\b`);

export const getRarityLine = (lore: string[]) =>
  removeFormatting(normalizeItemText(lore.at(-1) ?? "")).trim();

function getLoreRarity(lore: string[]): Rarity | undefined {
  const name = RARITY_LINE.exec(getRarityLine(lore))?.[1];
  return name === undefined ? undefined : RARITY_NAMES.get(name);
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

export function decodeSlots(blob: APIData): Slots {
  return decodeInventory(blob).map((item) => item && toItemView(item));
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

const CHECKED_REQUIREMENTS = ["SLAYER", "HEART_OF_THE_MOUNTAIN"];

const toItemRequirement = ({ type, slayer_boss_type, level, tier }: APIData): ItemRequirement =>
  type === "SLAYER" ? { type, boss: slayer_boss_type, level } : { type, tier };

export function parseItemsResource(raw: APIData): ItemsResource {
  // The museum keeps an armor set under the set's key, which its pieces name.
  const museum: Record<string, string> = {};
  for (const { id, museum_data: data } of raw.items) {
    if (!data?.category) continue;
    museum[id] = data.category;
    for (const set of Object.keys(data.armor_set_donation_xp ?? {})) museum[set] = data.category;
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
      expect(getLoreRarity(["§d§l§ka§r §d§lMYTHIC ACCESSORY §d§l§ka"])).toBe("MYTHIC");
      expect(getLoreRarity(["§d§l§ka§r §d§lSHINY MYTHIC DUNGEON SWORD §d§l§ka"])).toBe("MYTHIC");
    });

    it("should skip lore with no rarity", () => {
      expect(getLoreRarity(["§7A rare find"])).toBeUndefined();
      expect(getLoreRarity([])).toBeUndefined();
    });
  });
}
