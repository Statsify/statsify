/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getLegacyMaterialId } from "@statsify/hypixel-data";
import { ITEM_MODELS, PET_TEXTURES } from "#data";
import { prettify, type APIData } from "@statsify/util";
import {
  PET_SKIN_PREFIX,
  RARITIES,
  type ItemTexture,
  type ItemsResource,
  type Rarity,
  toRecord,
} from "#types";

// Hypixel's pack picks a dagger's attunement and a capsule's state by these.
const MODEL_STATE = ["td_attune_mode", "model", "failed", "active"] as const;

type ItemModel = Pick<ItemTexture, "model" | "customData">;

// NEU's model wins, as an item's own tag keeps the model it was made with.
function getItemModel(attributes: APIData = {}, itemModel?: string): ItemModel {
  const neuModel = attributes.id === undefined ? undefined : ITEM_MODELS[attributes.id];
  const model = neuModel ?? itemModel;

  if (!model) return {};

  const state = MODEL_STATE.filter((key) => typeof attributes[key] === "number");

  if (state.length === 0) return { model };

  return { model, customData: toRecord(state, (key) => attributes[key]) };
}

const DYE_COLOR_MASK = 0xf8_f8_f8;

const PLAYER_HEAD: ItemTexture = { kind: "item", id: 397, damage: 3 };

const NEAREST_RARITIES = toRecord(RARITIES, (rarity) => {
  const distance = (candidate: Rarity) =>
    Math.abs(RARITIES.indexOf(candidate) - RARITIES.indexOf(rarity));
  return RARITIES.toSorted((a, b) => distance(a) - distance(b));
});

export function getSkinHash(value: string): string | undefined {
  const { textures } = JSON.parse(Buffer.from(value, "base64").toString("utf8"));
  return textures?.SKIN?.url?.split("/").at(-1);
}

export function getItemTexture(item: APIData): ItemTexture {
  const model = getItemModel(item.tag?.ExtraAttributes, item.tag?.ItemModel);
  const value = item.tag?.SkullOwner?.Properties?.textures?.[0]?.Value;
  const skin = value && getSkinHash(value);

  if (skin) return { kind: "head", skin, ...model };

  const color = item.tag?.display?.color;

  return {
    kind: "item",
    id: item.id,
    damage: item.Damage,
    ...(color === undefined ? {} : { color: color & DYE_COLOR_MASK }),
    ...model,
  };
}

const PAPER_ID = getLegacyMaterialId("PAPER")!;

// Hypixel sends a trophy fish as paper with an item_model for each tier.
export const getTrophyFishTexture = (id: string, tier: string): ItemTexture => ({
  kind: "item",
  id: PAPER_ID,
  damage: 0,
  ...getItemModel({ id: `${id}_${tier.toUpperCase()}` }),
});

export function getResourceTexture({
  skin,
  material,
  durability,
  color,
  model,
}: ItemsResource["items"][string]): ItemTexture | undefined {
  const pack = model ? { model } : {};

  if (skin) return { kind: "head", skin, ...pack };
  const id = getLegacyMaterialId(material) ?? (model && PAPER_ID);

  if (!id) return undefined;

  const damage = durability ?? 0;

  if (color === undefined) return { kind: "item", id, damage, ...pack };

  const [red, green, blue] = color.split(",").map(Number);
  const rgb = (red << 16) | (green << 8) | blue;

  return { kind: "item", id, damage, color: rgb, ...pack };
}

export function describeItem(items: ItemsResource, id: string) {
  const found = items.items[id];
  return {
    name: found?.name ?? prettify(id),
    texture: found && getResourceTexture(found),
  };
}

interface PetTextureOptions {
  skin?: string | null;
  items?: ItemsResource;
}

export function getPetTexture(
  type: string,
  rarity: Rarity,
  { skin, items }: PetTextureOptions = {}
): ItemTexture {
  const skinned =
    skin && (PET_TEXTURES.skins[skin] ?? items?.items[`${PET_SKIN_PREFIX}${skin}`]?.skin);

  if (skinned) return { kind: "head", skin: skinned };

  const textures = PET_TEXTURES.pets[type] ?? {};
  const nearest = NEAREST_RARITIES[rarity].find((candidate) => textures[candidate]);

  return nearest ? { kind: "head", skin: textures[nearest]! } : PLAYER_HEAD;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getItemTexture", () => {
    it("should round a dyed color down to the nearest 8 a channel", () => {
      expect(
        getItemTexture({
          id: 301,
          Count: 1,
          Damage: 0,
          tag: { display: { color: 0x0f_10_17 } },
        })
      ).toMatchObject({ color: 0x08_10_10 });
    });

    it("should keep NEU's model and the attributes that pick its look", () => {
      const dagger = { id: 272, Count: 1, Damage: 0 };
      const model = ITEM_MODELS.FIREDUST_DAGGER;
      const attuned = { id: "FIREDUST_DAGGER", td_attune_mode: 1, uuid: "a" };

      expect(getItemTexture({ ...dagger, tag: { ExtraAttributes: attuned } })).toEqual({
        kind: "item",
        id: 272,
        damage: 0,
        model,
        customData: { td_attune_mode: 1 },
      });
      expect(
        getItemTexture({
          ...dagger,
          tag: {
            ExtraAttributes: { id: "FIREDUST_DAGGER", model: "SUMSUNG_1" },
          },
        })
      ).toEqual({ kind: "item", id: 272, damage: 0, model });
      expect(
        getItemTexture({
          ...dagger,
          tag: { ExtraAttributes: { id: "SOMETHING_NEW", td_attune_mode: 1 } },
        })
      ).toEqual({ kind: "item", id: 272, damage: 0 });
    });

    it("should fall back to the item's own model where NEU has none", () => {
      const dagger = { id: 272, Count: 1, Damage: 0 };

      expect(
        getItemTexture({
          ...dagger,
          tag: {
            ItemModel: "minecraft:goat_spawn_egg",
            ExtraAttributes: { id: "SOMETHING_NEW" },
          },
        }).model
      ).toBe("minecraft:goat_spawn_egg");
      expect(
        getItemTexture({
          ...dagger,
          tag: {
            ItemModel: "minecraft:blue_egg",
            ExtraAttributes: { id: "GOBLIN_EGG" },
          },
        }).model
      ).toBe(ITEM_MODELS.GOBLIN_EGG);
    });
  });
}
