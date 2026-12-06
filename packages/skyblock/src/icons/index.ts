/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Its own entry, so importing @statsify/skyblock doesn't load the textures addon.
import {
  type FlatIcon,
  FlatIcons,
  type FlatLayer,
  Textures,
  renderLegacyTooltipBackground,
} from "@statsify/textures";
import { type ItemStack, legacyItem } from "@statsify/hypixel-data";
import { getAssetPath, getResourcePackPath } from "@statsify/assets";
import { LRUCache } from "lru-cache";
import { TEXTURE_PATHS } from "#data";
import { TOOLTIP_SLICE, iconKey } from "../icon-key.js";
import { downloadImage } from "@statsify/rendering";
import { existsSync } from "node:fs";
import type { ItemTexture, Rarity } from "#types";

interface IconOptions {
  // A multiple of 16, the game's own size.
  size?: number;
  // The glint is drawn at its first frame, as a still inventory shows it.
  glint?: boolean;
  // A legacy icon draws 1.8's textures even while packs are loaded.
  legacy?: boolean;
}

type HeadSource = (hash: string) => Promise<Buffer | undefined>;

interface ItemIcon {
  png: Buffer;
  // A stand-in is Steve, drawn for a head whose skin didn't load.
  standIn: boolean;
}

export const SKIN_URL = "https://textures.minecraft.net/texture/";

const BASE_SIZE = 16;
const CACHE_SIZE = 2000;

const PACKS = [getAssetPath("minecraft-textures/latest"), getResourcePackPath("SkyBlock")];

const TOOLTIP_SIZE = 2 * TOOLTIP_SLICE + 1;

const GRASS = 2;
const LEAVES = 18;
const LEAVES_2 = 161;
const TALL_GRASS = 31;
const DOUBLE_PLANT = 175;
const VINE = 106;
const LILY_PAD = 111;
const LEATHER = new Set([298, 299, 300, 301]);
const POTION = 373;
const SPAWN_EGG = 383;
const SKULL = 397;
const FIREWORK_CHARGE = 402;
const BANNER = 425;
const CHESTS = new Set([54, 130, 146]);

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

  if (LEATHER.has(id))
    return {
      kind: "layers",
      layers: [{ path, tint: color ?? LEATHER_COLOR }, { path: `${path}_overlay` }],
    };
  if (CHESTS.has(id)) return { kind: "chest", path };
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

  // Eggs draw white, as the game does for an entity with no egg colors.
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

let headSource: HeadSource = (hash) => downloadImage(`${SKIN_URL}${hash}`);

export function setHeadSource(source: HeadSource) {
  headSource = source;
  icons.clear();
}

const flatIcons = new FlatIcons(getAssetPath("minecraft-textures/default"));

let textures: Promise<Textures | undefined> | undefined;

const getTextures = () =>
  (textures ??= PACKS.every((pack) => existsSync(pack))
    ? Textures.load(PACKS)
    : Promise.resolve(undefined));

export const hasResourcePacks = async () => (await getTextures()) !== undefined;

export async function getTooltip(rarity?: Rarity) {
  const textures = await getTextures();
  if (!textures) return renderLegacyTooltipBackground(TOOLTIP_SIZE, TOOLTIP_SIZE);

  // The pack still calls Divine by its old name.
  const style =
    rarity && `hypixel_skyblock:${rarity === "DIVINE" ? "supreme" : rarity.toLowerCase()}`;
  return textures.renderTooltipBackground(TOOLTIP_SIZE, TOOLTIP_SIZE, style);
}

function toItemStack(texture: ItemTexture, glint: boolean) {
  const { model: itemModel, customData } = texture;
  if (texture.kind === "head") {
    const head: ItemStack = {
      id: "minecraft:player_head",
      itemModel,
      skin: `${SKIN_URL}${texture.skin}`,
      enchanted: glint,
    };
    return head;
  }

  const item = legacyItem(texture.id, texture.damage);
  if (!item) return undefined;

  const stack: ItemStack = {
    ...item,
    itemModel,
    customData,
    color: texture.color,
    enchanted: glint,
  };
  return stack;
}

async function drawIcon(
  texture: ItemTexture,
  size: number,
  glint: boolean,
  legacy: boolean,
  key: string
): Promise<ItemIcon | undefined> {
  const url = texture.kind === "head" ? `${SKIN_URL}${texture.skin}` : undefined;
  const skin =
    texture.kind === "head" ? await headSource(texture.skin).catch(() => undefined) : undefined;
  const skins = url && skin ? { [url]: skin } : undefined;

  // A skin that fails draws Steve, as the game does, and isn't cached.
  const standIn = url !== undefined && !skin;
  if (standIn) icons.delete(key);

  const scale = size / BASE_SIZE;
  const packs = legacy ? undefined : await getTextures();
  const item = toItemStack(texture, glint);

  // The 1.8 icon stands in for an item the packs can't draw.
  const png = item && (await packs?.renderItem(item, scale, 0, skins).catch(() => undefined));
  if (png) return { png, standIn: false };

  const plan = standIn ? { kind: "head" as const } : getPlan(texture);
  if (!plan) return undefined;

  return { png: await flatIcons.render(plan, scale, glint, skins), standIn };
}

const icons = new LRUCache<string, Promise<ItemIcon | undefined>>({
  max: CACHE_SIZE,
});

export function getItemIcon(
  texture: ItemTexture,
  { size = BASE_SIZE, glint = false, legacy = false }: IconOptions = {}
): Promise<ItemIcon | undefined> {
  const key = `${iconKey(texture)}:${size}:${glint}:${legacy}`;
  let icon = icons.get(key);

  if (!icon) {
    icon = drawIcon(texture, size, glint, legacy, key);
    icon.catch(() => icons.delete(key));
    icons.set(key, icon);
  }

  return icon;
}
