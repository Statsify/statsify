/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// Its own entry, so a browser can build icon URLs without the package's data.
import type { ItemTexture } from "#types";

export const ICON_SIZES = [16, 32, 64] as const;

export type IconSize = (typeof ICON_SIZES)[number];

export const MAX_ICON_KEY_LENGTH = 256;

// 1.8's highest item id, the last music disc.
const MAX_ITEM_ID = 2267;
const MAX_DAMAGE = 32_767;

// One spelling per texture, so each has a single edge cache entry.
const NUMBER = "(0|[1-9]\\d{0,4})";
const ITEM_KEY = new RegExp(
  `^item-${NUMBER}-${NUMBER}(?:-(0|[1-9a-f][\\da-f]{0,5}))?$`,
);
// Texture URLs drop a hash's leading zeros, so some are under 64 long.
const HEAD_KEY = /^head-([\da-f]{1,64})$/;

// Hypixel's pack picks a dagger's attunement and a capsule's state by these.
export const MODEL_STATE = [
  "td_attune_mode",
  "model",
  "failed",
  "active",
] as const;

// A pack key is the 1.8 key, then the item_model and the model state, if any.
const PACK_KEY = /^v2~([^~]+)(?:~([\w-]+))?(?:~([\d_-]+))?$/;
const STATE_VALUE = /^(0|-?[1-9]\d{0,9})?$/;
const RESOURCE_ID = /^([\d_a-z.-]+:)?[\d_a-z./-]+$/;

interface ParsedIconKey {
  texture: ItemTexture;
  // Keys from before the packs draw 1.8's textures, as their cached copies do.
  legacy: boolean;
}

const encodeModel = (model: string) =>
  btoa(model).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

const decodeModel = (encoded: string) => {
  // atob throws on a length no encoding produces.
  if (encoded.length % 4 === 1) return undefined;
  const model = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
  return RESOURCE_ID.test(model) && encodeModel(model) === encoded
    ? model
    : undefined;
};

function legacyKey(texture: ItemTexture) {
  if (texture.kind === "head") return `head-${texture.skin}`;
  const color =
    texture.color === undefined ? "" : `-${texture.color.toString(16)}`;
  return `item-${texture.id}-${texture.damage}${color}`;
}

export function iconKey(texture: ItemTexture): string {
  const key = `v2~${legacyKey(texture)}`;
  if (!texture.model) return key;

  const model = `${key}~${encodeModel(texture.model)}`;
  const state = MODEL_STATE.map((name) => texture.customData?.[name] ?? "");
  return state.every((value) => value === "")
    ? model
    : `${model}~${state.join("_")}`;
}

function parseLegacyKey(key: string): ItemTexture | undefined {
  const head = HEAD_KEY.exec(key);
  if (head) return { kind: "head", skin: head[1] };

  const item = ITEM_KEY.exec(key);
  if (!item) return undefined;

  const [id, damage] = [Number(item[1]), Number(item[2])];
  if (id > MAX_ITEM_ID || damage > MAX_DAMAGE) return undefined;

  return item[3] === undefined
    ? { kind: "item", id, damage }
    : { kind: "item", id, damage, color: Number.parseInt(item[3], 16) };
}

function parsePackKey(key: string): ItemTexture | undefined {
  const parts = PACK_KEY.exec(key);
  const texture = parts && parseLegacyKey(parts[1]);
  if (!texture || parts[2] === undefined) return texture ?? undefined;

  const model = decodeModel(parts[2]);
  if (!model) return undefined;
  if (parts[3] === undefined) return { ...texture, model };

  const state = parts[3].split("_");
  if (state.length !== MODEL_STATE.length) return undefined;
  if (!state.every((value) => STATE_VALUE.test(value))) return undefined;
  if (state.every((value) => value === "")) return undefined;

  const customData = Object.fromEntries(
    MODEL_STATE.map((name, index) => [name, state[index]] as const)
      .filter(([, value]) => value !== "")
      .map(([name, value]) => [name, Number(value)]),
  );
  return { ...texture, model, customData };
}

export function parseIconKey(key: string): ParsedIconKey | undefined {
  const legacy = parseLegacyKey(key);
  if (legacy) return { texture: legacy, legacy: true };

  const texture = parsePackKey(key);
  return texture && { texture, legacy: false };
}

export const isIconSize = (size: number): size is IconSize =>
  ICON_SIZES.includes(size as IconSize);

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("parseIconKey", () => {
    it("should read back every key iconKey writes", () => {
      const textures: ItemTexture[] = [
        { kind: "item", id: 0, damage: 0 },
        { kind: "item", id: 2267, damage: 32_767 },
        { kind: "item", id: 301, damage: 0, color: 0xff_ff_ff },
        { kind: "item", id: 301, damage: 0, color: 0 },
        { kind: "head", skin: "a".repeat(64) },
        { kind: "head", skin: "1".repeat(61) },
        { kind: "item", id: 339, damage: 0, model: "minecraft:paper" },
        {
          kind: "item",
          id: 272,
          damage: 0,
          model: "hypixel_skyblock:item/firedust_dagger",
          customData: { td_attune_mode: 1 },
        },
        {
          kind: "head",
          skin: "abc",
          model: "hypixel_skyblock:item/critter_capsule",
          customData: { failed: 0, active: -1 },
        },
      ];
      for (const texture of textures) {
        expect(parseIconKey(iconKey(texture))).toEqual({
          texture,
          legacy: false,
        });
      }
    });

    it("should read the keys from before the packs as 1.8's", () => {
      expect(parseIconKey("item-301-0-ff")).toEqual({
        texture: { kind: "item", id: 301, damage: 0, color: 0xff },
        legacy: true,
      });
      expect(parseIconKey("head-abc")).toEqual({
        texture: { kind: "head", skin: "abc" },
        legacy: true,
      });
    });

    it("should refuse keys outside 1.8's ranges or the one spelling", () => {
      const paper = btoa("minecraft:paper").replace(/=+$/, "");
      for (const key of [
        "v2~item-2268-0",
        "v2~item-1-0~",
        "v2~item-1-0~~1___",
        `v2~item-1-0~${paper}=`,
        `v2~item-1-0~${paper}~`,
        `v2~item-1-0~${paper}~___`,
        `v2~item-1-0~${paper}~1__`,
        `v2~item-1-0~${paper}~01___`,
        `v2~item-1-0~${btoa("Minecraft:Paper")}`,
        "v2~item-1-0~a",
        "v2~v2~item-1-0",
        "item-2268-0",
        "item-1-32768",
        "item-01-0",
        "item-1-0-1000000",
        "item-1-0-0a",
        "item-1-0-FF",
        "item--1-0",
        "item-1",
        "head-",
        "head-ABC",
        `head-${"a".repeat(65)}`,
        "head-abc.png",
      ]) {
        expect(parseIconKey(key)).toBeUndefined();
      }
    });
  });
}
