/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import nbt from "prismarine-nbt";
import { ARMOR, HOTBAR_SIZE, getHypixelItem } from "./kits.ts";
import { getLegacyBannerPattern, getLegacyDye, getLegacyEffect } from "./legacy-items.ts";
import { type ItemStack, withNamespace } from "./item-stack.ts";
import type { APIData } from "@statsify/util";
import { gunzipSync } from "node:zlib";

const base64Bytes = (base64: string) =>
  Uint8Array.from(atob(base64), (char) => char.codePointAt(0)!);

export const SKIN_HOST = "textures.minecraft.net";

export function parseSkinUrl(value: string) {
  const profile = JSON.parse(new TextDecoder().decode(base64Bytes(value)));

  const url = profile.textures?.SKIN?.url;
  if (url === undefined) return undefined;

  const skin = new URL(url);
  if (skin.hostname !== SKIN_HOST) throw new Error(`${url} isn't on ${SKIN_HOST}`);

  skin.protocol = "https:";
  return skin.href;
}

function itemStack({ id, Count, Damage, tag }: APIData): ItemStack | undefined {
  if (id === undefined) return;

  const item = getHypixelItem(id, Damage);
  if (!item) return;

  const texture = tag?.SkullOwner?.Properties?.textures?.[0]?.Value;
  const effects = tag?.CustomPotionEffects?.map(({ Id, Amplifier = 0 }: APIData) => {
    const effect = getLegacyEffect(Id);
    if (!effect) throw new Error(`No 1.8 effect ${Id}`);
    return { id: effect, amplifier: Amplifier };
  });

  const banner = tag?.BlockEntityTag;
  const patterns = banner?.Patterns?.map(({ Pattern, Color }: APIData) => ({
    pattern: getLegacyBannerPattern(Pattern),
    color: getLegacyDye(Color),
  }));

  return {
    ...item,
    // 1.8 colors a banner by its Base before its Damage
    id: banner?.Base === undefined ? item.id : withNamespace(`${getLegacyDye(banner.Base)}_banner`),
    patterns: patterns !== undefined && patterns.length > 0 ? patterns : undefined,
    count: Count,
    name: tag?.display?.Name,
    lore: tag?.display?.Lore,
    color: tag?.display?.color,
    // Hypixel adds an empty ench list for the glint
    enchanted: tag?.ench !== undefined || undefined,
    effects: effects !== undefined && effects.length > 0 ? effects : item.effects,
    unbreakable: tag?.Unbreakable === 1 || undefined,
    hideFlags: tag?.HideFlags,
    skin: texture === undefined ? undefined : parseSkinUrl(texture),
  };
}

export function fromHypixelNBT(inventory: APIData): (ItemStack | undefined)[] {
  const { i: items } = nbt.simplify(
    nbt.parseUncompressed(gunzipSync(Buffer.from(inventory.data)), "big")
  );
  if (!Array.isArray(items)) throw new TypeError("Hypixel's inventory NBT should have an i list");

  return items.map(itemStack);
}

export const playerInventoryOrder = <T>(slots: T[]) => [
  ...slots.slice(HOTBAR_SIZE, ARMOR.boots),
  ...slots.slice(0, HOTBAR_SIZE),
];
