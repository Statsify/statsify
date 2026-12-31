/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ItemStack, getLegacyItem } from "@statsify/hypixel-data";
import { LRUCache } from "lru-cache";
import { type ItemTexture, TEXTURE_PATHS } from "@statsify/skyblock";
import { Textures } from "@statsify/textures";
import { createCanvas, loadImage } from "@statsify/rendering";
import { existsSync } from "node:fs";
import { getAssetPath, getMinecraftTexturePath, getResourcePackPath } from "@statsify/assets";
import type { Canvas, CanvasRenderingContext2D, Image } from "skia-canvas";

export type HeadLoader = (hash: string) => Promise<Buffer>;

interface IconOptions {
  // A multiple of 16, the game's own size.
  size?: number;
  loadHead: HeadLoader;
}

type LegacyTexture = Extract<ItemTexture, { kind: "item" }>;

const BASE_SIZE = 16;
const CACHE_SIZE = 2000;

const PACKS = [getAssetPath("minecraft-textures/latest"), getResourcePackPath("SkyBlock")];

const UNDRAWABLE_ITEM_CODES = [
  "UnsupportedModel",
  "MissingDefinition",
  "MissingSkin",
  "MissingTexture",
];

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
const FOLIAGE_COLOR = 0x48_b5_18;
const GRASS_COLOR = 0x68_a3_16;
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

interface Layer {
  path: string;
  tint?: number;
}

type FlatIcon =
  | { kind: "layers"; layers: Layer[] }
  | { kind: "chest" | "banner" | "face"; path: string }
  | { kind: "head" };

const getBlockTint = (id: number, damage: number) => {
  if (id === LEAVES) return [FOLIAGE_COLOR, PINE_COLOR, BIRCH_COLOR][damage & 3] ?? FOLIAGE_COLOR;
  if (id === LEAVES_2 || id === VINE) return FOLIAGE_COLOR;

  if ((id === TALL_GRASS && damage > 0) || (id === DOUBLE_PLANT && (damage === 2 || damage === 3)))
    return GRASS_COLOR;

  if (id === LILY_PAD) return LILY_PAD_COLOR;

  return undefined;
};

function getPotionLayers(damage: number): Layer[] {
  const effect = POTION_EFFECTS[damage & 15];
  const splash = (damage & SPLASH) !== 0;

  if (effect) return [{ path: `items/potion_bottle_${splash ? "splash_" : ""}${effect}` }];

  return [
    { path: "items/potion_overlay", tint: WATER_COLOR },
    { path: `items/potion_bottle_${splash ? "splash" : "drinkable"}` },
  ];
}

function getLayers({ id, damage, color }: LegacyTexture, path: string): Layer[] {
  if (LEATHER.includes(id))
    return [{ path, tint: color ?? LEATHER_COLOR }, { path: `${path}_overlay` }];

  if (id === POTION) return getPotionLayers(damage);
  if (id === SPAWN_EGG) return [{ path }, { path: "items/spawn_egg_overlay" }];

  if (id === FIREWORK_CHARGE)
    return [{ path }, { path: "items/fireworks_charge_overlay", tint: FIREWORK_COLOR }];

  if (id === GRASS) return [{ path }, { path: "blocks/grass_side_overlay", tint: GRASS_COLOR }];

  return [{ path, tint: getBlockTint(id, damage) }];
}

function getFlatIcon(texture: ItemTexture): FlatIcon | undefined {
  if (texture.kind === "head") return { kind: "head" };

  const { id, damage } = texture;
  const path = TEXTURE_PATHS[`${id}:${damage}`] ?? TEXTURE_PATHS[id];

  if (!path) return undefined;
  if (CHESTS.includes(id)) return { kind: "chest", path };
  if (id === BANNER) return { kind: "banner", path };
  if (id === SKULL) return { kind: "face", path };

  return { kind: "layers", layers: getLayers(texture, path) };
}

const images = new Map<string, Promise<Image>>();
const loadTexture = (path: string) => {
  let image = images.get(path);

  if (!image) {
    image = loadImage(getMinecraftTexturePath(`textures/${path}.png`));
    images.set(path, image);
  }

  return image;
};

async function drawLayer({ path, tint }: Layer) {
  const image = await loadTexture(path);
  const layer = createCanvas(BASE_SIZE, BASE_SIZE);
  const ctx = layer.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  // An animated texture stacks its frames from the top down.
  ctx.drawImage(image, 0, 0, image.width, image.width, 0, 0, BASE_SIZE, BASE_SIZE);

  if (tint !== undefined) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = `#${tint.toString(16).padStart(6, "0")}`;
    ctx.fillRect(0, 0, BASE_SIZE, BASE_SIZE);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(image, 0, 0, image.width, image.width, 0, 0, BASE_SIZE, BASE_SIZE);
  }

  return layer;
}

const drawFace = (ctx: CanvasRenderingContext2D, skin: Image, hat = true) => {
  ctx.drawImage(skin, 8, 8, 8, 8, 0, 0, BASE_SIZE, BASE_SIZE);
  if (hat) ctx.drawImage(skin, 40, 8, 8, 8, 0, 0, BASE_SIZE, BASE_SIZE);
};

// 1.8 drops the hat when the skin's top-right corner has no transparency.
const hasHat = (skin: Image) => {
  const corner = createCanvas(32, 32);
  const ctx = corner.getContext("2d");
  ctx.drawImage(skin, 32, 0, 32, 32, 0, 0, 32, 32);

  return ctx.getImageData(0, 0, 32, 32).data.some((value, index) => index % 4 === 3 && value < 128);
};

async function drawBase(flatIcon: FlatIcon, skin?: Buffer) {
  const canvas = createCanvas(BASE_SIZE, BASE_SIZE);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  switch (flatIcon.kind) {
    case "layers": {
      const layers = await Promise.all(flatIcon.layers.map(drawLayer));

      for (const layer of layers) ctx.drawImage(layer, 0, 0);

      break;
    }

    case "head": {
      const image = skin ? await loadImage(skin) : await loadTexture("entity/steve");
      drawFace(ctx, image, hasHat(image));
      break;
    }

    case "face": {
      drawFace(ctx, await loadTexture(flatIcon.path));
      break;
    }

    // The chest's front is its base, lid and latch from the entity texture.
    case "chest": {
      const image = await loadTexture(flatIcon.path);
      ctx.drawImage(image, 14, 33, 14, 10, 1, 5, 14, 10);
      ctx.drawImage(image, 14, 14, 14, 5, 1, 1, 14, 5);
      ctx.drawImage(image, 1, 1, 2, 4, 7, 4, 2, 4);
      break;
    }

    case "banner": {
      ctx.drawImage(await loadTexture(flatIcon.path), 1, 1, 20, 40, 4, 0, 8, 16);
      break;
    }
  }

  return canvas;
}

let textures: Promise<Textures | undefined> | undefined;

const getTextures = () =>
  (textures ??= PACKS.every((pack) => existsSync(pack))
    ? Textures.load(PACKS).catch((error) => {
        textures = undefined;
        throw error;
      })
    : Promise.resolve(undefined));

function getPackItem(texture: ItemTexture): ItemStack | undefined {
  const { model: itemModel, customData } = texture;

  if (texture.kind === "head")
    return { id: "minecraft:player_head", itemModel, skin: texture.skin };

  const item =
    getLegacyItem(texture.id, texture.damage) ?? (itemModel ? { id: itemModel } : undefined);

  return item && { ...item, itemModel, customData, color: texture.color };
}

async function drawPackIcon(texture: ItemTexture, size: number, skin?: Buffer) {
  const packs = await getTextures();
  const item = getPackItem(texture);

  if (!packs || !item) return undefined;

  const skins = item.skin && skin ? { [item.skin]: skin } : undefined;
  const icon = await packs.renderItem(item, size / BASE_SIZE, skins).catch((error) => {
    if (UNDRAWABLE_ITEM_CODES.includes(error.code)) return undefined;
    throw error;
  });

  return icon && loadImage(icon);
}

async function drawFlatIcon(texture: ItemTexture, skin?: Buffer) {
  const flatIcon = getFlatIcon(texture);
  return flatIcon && drawBase(flatIcon, skin);
}

const icons = new LRUCache<string, Promise<Canvas | undefined>>({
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

async function drawIcon(texture: ItemTexture, key: string, size: number, loadHead: HeadLoader) {
  let skin: Buffer | undefined;

  if (texture.kind === "head") {
    skin = await loadHead(texture.skin).catch(() => undefined);
    if (!skin) icons.delete(key);
  }

  const icon = (await drawPackIcon(texture, size, skin)) ?? (await drawFlatIcon(texture, skin));

  if (!icon) return undefined;

  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(icon, 0, 0, size, size);

  return canvas;
}

export function getItemIcon(
  texture: ItemTexture,
  { size = BASE_SIZE, loadHead }: IconOptions
): Promise<Canvas | undefined> {
  const key = getCacheKey(texture, size);
  let icon = icons.get(key);

  if (!icon) {
    icon = drawIcon(texture, key, size, loadHead);
    icon.catch(() => icons.delete(key));
    icons.set(key, icon);
  }

  return icon;
}
