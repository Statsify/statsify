/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type FlatIcon, FlatIcons, type FlatLayer, Textures } from "@statsify/textures";
import { type ItemStack, getLegacyItem } from "@statsify/hypixel-data";
import { type ItemTexture, TEXTURE_PATHS } from "@statsify/skyblock";
import { getAssetPath, getResourcePackPath } from "@statsify/assets";
import type { Image } from "skia-canvas";
import { LRUCache } from "lru-cache";
import { existsSync } from "node:fs";
import { loadImage } from "@statsify/rendering";

export type HeadLoader = (hash: string) => Promise<Buffer | undefined>;

interface IconOptions {
  // A multiple of 16, the game's own size.
  size?: number;
  loadHead: HeadLoader;
}

const SKIN_URL = "https://textures.minecraft.net/texture/";

const BASE_SIZE = 16;
const CACHE_SIZE = 2000;

const PACKS = [getAssetPath("minecraft-textures/latest"), getResourcePackPath("SkyBlock")];

const UNDRAWABLE_ITEM_CODES = [
  "UnsupportedModel",
  "MissingDefinition",
  "MissingSkin",
  "MissingTexture",
] as const;

const GRASS = 2;
const LEAVES = 18;
const LEAVES_2 = 161;
const TALL_GRASS = 31;
const DOUBLE_PLANT = 175;
const VINE = 106;
const LILY_PAD = 111;
const LEATHER = [298, 299, 300, 301];
const POTION = 373;
const SPAWN_EGG = 383;
const SKULL = 397;
const FIREWORK_CHARGE = 402;
const BANNER = 425;
const CHESTS = [54, 130, 146];

const LEATHER_COLOR = 0xa0_65_40;
const WATER_COLOR = 0x38_5d_c6;
const FIREWORK_COLOR = 0x8a_8a_8a;
const PINE_COLOR = 0x61_99_61;
const BIRCH_COLOR = 0x80_a7_55;
const VINE_COLOR = 0x48_b5_18;
const LILY_PAD_COLOR = 0x71_c3_5c;

// 1.8 potions keep their effect in Damage's low four bits.
const POTION_EFFECTS = [
  undefined,
  "regeneration",
  "moveSpeed",
  "fireResistance",
  "poison",
  "heal",
  "nightVision",
  undefined,
  "weakness",
  "damageBoost",
  "moveSlowdown",
  "jump",
  "harm",
  "waterBreathing",
  "invisibility",
  undefined,
];
const SPLASH = 0x40_00;

const getBlockTint = (id: number, damage: number): FlatLayer["tint"] => {
  if (id === LEAVES) return [undefined, PINE_COLOR, BIRCH_COLOR][damage & 3] ?? "foliage";
  if (id === LEAVES_2) return "foliage";
  if ((id === TALL_GRASS && damage > 0) || (id === DOUBLE_PLANT && (damage === 2 || damage === 3)))
    return "grass";
  if (id === VINE) return VINE_COLOR;
  if (id === LILY_PAD) return LILY_PAD_COLOR;
  return undefined;
};

function getPlan(texture: ItemTexture): FlatIcon | undefined {
  if (texture.kind === "head") return { kind: "head", skin: `${SKIN_URL}${texture.skin}` };

  const { id, damage, color } = texture;
  const path = TEXTURE_PATHS[`${id}:${damage}`] ?? TEXTURE_PATHS[id];
  if (!path) return undefined;

  if (LEATHER.includes(id))
    return {
      kind: "layers",
      layers: [{ path, tint: color ?? LEATHER_COLOR }, { path: `${path}_overlay` }],
    };
  if (CHESTS.includes(id)) return { kind: "chest", path };
  if (id === BANNER) return { kind: "banner", path };
  if (id === SKULL) return { kind: "face", path };

  if (id === POTION) {
    const effect = POTION_EFFECTS[damage & 15];
    const splash = (damage & SPLASH) !== 0;
    if (effect)
      return {
        kind: "layers",
        layers: [{ path: `items/potion_bottle_${splash ? "splash_" : ""}${effect}` }],
      };
    return {
      kind: "layers",
      layers: [
        { path: "items/potion_overlay", tint: WATER_COLOR },
        { path: `items/potion_bottle_${splash ? "splash" : "drinkable"}` },
      ],
    };
  }

  if (id === SPAWN_EGG)
    return {
      kind: "layers",
      layers: [{ path }, { path: "items/spawn_egg_overlay" }],
    };
  if (id === FIREWORK_CHARGE)
    return {
      kind: "layers",
      layers: [{ path }, { path: "items/fireworks_charge_overlay", tint: FIREWORK_COLOR }],
    };
  if (id === GRASS)
    return {
      kind: "layers",
      layers: [{ path }, { path: "blocks/grass_side_overlay", tint: "grass" }],
    };

  return {
    kind: "layers",
    layers: [{ path, tint: getBlockTint(id, damage) }],
  };
}

const flatIcons = new FlatIcons(getAssetPath("minecraft-textures/default"));

let textures: Promise<Textures | undefined> | undefined;

const getTextures = () =>
  (textures ??= PACKS.every((pack) => existsSync(pack))
    ? Textures.load(PACKS).catch((error) => {
        textures = undefined;
        throw error;
      })
    : Promise.resolve(undefined));

function toItemStack(texture: ItemTexture) {
  const { model: itemModel, customData } = texture;
  if (texture.kind === "head") {
    const head: ItemStack = {
      id: "minecraft:player_head",
      itemModel,
      skin: `${SKIN_URL}${texture.skin}`,
    };
    return head;
  }

  const item = getLegacyItem(texture.id, texture.damage);
  if (!item) return undefined;

  const stack: ItemStack = {
    ...item,
    itemModel,
    customData,
    color: texture.color,
  };
  return stack;
}

async function drawIcon(texture: ItemTexture, key: string, size: number, loadHead: HeadLoader) {
  const url = texture.kind === "head" ? `${SKIN_URL}${texture.skin}` : undefined;
  const skin =
    texture.kind === "head" ? await loadHead(texture.skin).catch(() => undefined) : undefined;
  const skins = url && skin ? { [url]: skin } : undefined;

  const standIn = url !== undefined && !skin;
  if (standIn) icons.delete(key);

  const scale = size / BASE_SIZE;
  const packs = await getTextures();
  const item = toItemStack(texture);

  // The 1.8 icon stands in for an item the packs can't draw.
  const png =
    item &&
    (await packs?.renderItem(item, scale, 0, skins).catch((error) => {
      if (UNDRAWABLE_ITEM_CODES.includes(error.code)) return undefined;
      throw error;
    }));
  if (png) return loadImage(png);

  const plan = standIn ? { kind: "head" as const } : getPlan(texture);
  if (!plan) return undefined;

  return loadImage(await flatIcons.render(plan, scale, skins));
}

const icons = new LRUCache<string, Promise<Image | undefined>>({
  max: CACHE_SIZE,
});

const getCacheKey = (texture: ItemTexture, size: number) => {
  const item =
    texture.kind === "head"
      ? texture.skin
      : `${texture.id}:${texture.damage}:${texture.color ?? ""}`;
  const state = Object.entries(texture.customData ?? {}).map(([name, value]) => `${name}=${value}`);
  return `${item}|${texture.model ?? ""}|${state.join(",")}|${size}`;
};

export function getItemIcon(
  texture: ItemTexture,
  { size = BASE_SIZE, loadHead }: IconOptions
): Promise<Image | undefined> {
  const key = getCacheKey(texture, size);
  let icon = icons.get(key);

  if (!icon) {
    icon = drawIcon(texture, key, size, loadHead);
    icon.catch(() => icons.delete(key));
    icons.set(key, icon);
  }

  return icon;
}
