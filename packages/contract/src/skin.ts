/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput, UuidInput } from "./inputs.ts";
import { SmashHeroesClass, WARLORDS_CLASSES } from "@statsify/schemas";
import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { z } from "zod";
import type { GetSkinTexturesResponse } from "@statsify/api-client";

const POSES = ["standing", "punch", "sneak", "jump", "swim", "fly"] as const;

const ARMOR_MATERIALS = [
  "leather",
  "chainmail",
  "iron",
  "gold",
  "diamond",
  "copper",
  "netherite",
] as const;

const SKULLS = ["skeleton", "wither_skeleton", "zombie", "creeper"] as const;

// Older textures write this hash with fewer than 64 digits
const TEXTURE_HASH = /^[\da-f]{1,64}$/;

const armorPiece = z.object({
  material: z.enum(ARMOR_MATERIALS),
  color: z.number().int().min(0).max(0xff_ff_ff).optional(),
  enchanted: z.boolean().optional(),
});

const helmet = z.xor([
  armorPiece,
  z.object({ head: z.string().regex(TEXTURE_HASH) }),
  z.object({ skull: z.enum(SKULLS) }),
]);

const armor = z.object({
  helmet: helmet.optional(),
  chestplate: armorPiece.optional(),
  leggings: armorPiece.optional(),
  boots: armorPiece.optional(),
});

const queryAngle = (limit: number) => z.coerce.number().min(-limit).max(limit);

const MIN_SCENE_SIZE = 64;
const MAX_SCENE_SIZE = 1024;

const sceneSize = z.coerce.number().int().min(MIN_SCENE_SIZE).max(MAX_SCENE_SIZE);

const sceneCamera = (camera: { yaw: number; pitch: number; width: number; height: number }) =>
  z.object({
    yaw: queryAngle(Math.PI * 2)
      .default(camera.yaw)
      .describe("Camera angle around the scene in radians: 0 faces the front, π the back"),
    pitch: queryAngle(Math.PI / 2)
      .default(camera.pitch)
      .describe("Camera angle above the horizon in radians"),
    width: sceneSize.default(camera.width),
    height: sceneSize.default(camera.height),
  });

const KART_CAMERA = {
  width: 600,
  height: 450,
  yaw: -Math.PI / 6,
  pitch: Math.PI / 10,
};

const KartRenderInput = sceneCamera(KART_CAMERA).extend({
  kart: z.string().describe("The player's stored skin_active, such as YELLOW_KART;DRAGON_TAMER"),
  uuid: UuidInput.shape.uuid
    .optional()
    .describe("The player seated in the kart. Without one, the kart is drawn empty"),
  helmet: z
    .string()
    .optional()
    .describe("The player's stored helmet_active, such as HELMET_5_5 or NO_HELMET"),
  jacket: z
    .string()
    .optional()
    .describe(
      "The player's stored jacket_active, such as GOLD_JACKET, LEATHER_JACKET:RED or NO_JACKET"
    ),
  pants: z
    .string()
    .optional()
    .describe("The player's stored pants_active, such as GOLD_PANTS or NO_PANTS"),
  shoes: z
    .string()
    .optional()
    .describe("The player's stored shoes_active, such as GOLD_SHOES or NO_SHOES"),
  extruded: z.stringbool().prefault("false").describe("Draw the skin's outer layer in 3D"),
});

const WARLORDS_CAMERA = {
  player: { width: 600, height: 800, yaw: Math.PI / 6, pitch: Math.PI / 18 },
  weapon: { width: 600, height: 600, yaw: -Math.PI / 6, pitch: Math.PI / 18 },
  mount: {
    width: 600,
    height: 800,
    yaw: (2 * Math.PI) / 9,
    pitch: (5 * Math.PI) / 72,
  },
};

const WARLORDS_TEAMS = ["blue", "red"] as const;
const WARLORDS_MOUNT_IDS = [
  "noble_steed",
  "undying_mare",
  "corpse_mare",
  "war_horse",
  "battle_beast",
  "raging_stallion",
  "molly_the_donkey",
] as const;

const MAX_WARLORDS_HELMET = 3;
const MAX_WARLORDS_ARMOR = 2;

const warlordsSelection = (max: number) => z.coerce.number().int().min(0).max(max).default(0);

const warlordsWeapon = z
  .string()
  .describe("The weapon's stored weapon_inventory material, such as STONE_HOE");

const warlordsMount = z.enum(WARLORDS_MOUNT_IDS).describe("The player's stored selected_mount");

const WarlordsRenderInput = sceneCamera(WARLORDS_CAMERA.player)
  .extend({
    yaw: queryAngle(Math.PI * 2)
      .optional()
      .describe("Camera angle around the scene in radians: 0 faces the front, π the back"),
    pitch: queryAngle(Math.PI / 2)
      .optional()
      .describe("Camera angle above the horizon in radians"),
    uuid: UuidInput.shape.uuid.describe("The player in their class's helmet and armor"),
    class: z.enum(WARLORDS_CLASSES).describe("The player's stored chosen_class"),
    helmet: warlordsSelection(MAX_WARLORDS_HELMET).describe(
      "The class's stored <class>_helmet_selection"
    ),
    armor: warlordsSelection(MAX_WARLORDS_ARMOR).describe(
      "The class's stored <class>_armor_selection"
    ),
    team: z
      .enum(WARLORDS_TEAMS)
      .default("blue")
      .describe("The team colors the helmet and armor are drawn in"),
    weapon: warlordsWeapon.optional(),
    mount: warlordsMount
      .optional()
      .describe("The player's stored selected_mount, which the player rides"),
    extruded: z.stringbool().prefault("false").describe("Draw the skin's outer layer in 3D"),
  })
  .transform(({ yaw, pitch, ...input }) => {
    const camera = input.mount ? WARLORDS_CAMERA.mount : WARLORDS_CAMERA.player;
    return { ...input, yaw: yaw ?? camera.yaw, pitch: pitch ?? camera.pitch };
  });

const WarlordsWeaponRenderInput = sceneCamera(WARLORDS_CAMERA.weapon).extend({
  weapon: warlordsWeapon,
});

const WarlordsMountRenderInput = sceneCamera(WARLORDS_CAMERA.mount).extend({
  mount: warlordsMount,
});

const SMASH_CAMERA = { width: 600, height: 800, yaw: -Math.PI / 6, pitch: Math.PI / 18 };

const SmashRenderInput = sceneCamera(SMASH_CAMERA).extend({
  hero: z
    .enum(Object.keys(SmashHeroesClass) as (keyof typeof SmashHeroesClass)[])
    .describe("The player's stored active_class"),
  master: z
    .stringbool()
    .prefault("false")
    .describe("Draw the hero's Master Skin, the player's stored masterArmor_<hero>"),
});

const SkinRenderInput = UuidInput.extend({
  yaw: queryAngle(Math.PI * 2)
    .optional()
    .describe("Camera angle around the player in radians: 0 faces the front, π the back"),
  pose: z.enum(POSES).optional(),
  cape: z.stringbool().optional().describe("Draw the player's cape, if they have one"),
  armor: z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value);
      } catch {
        ctx.issues.push({
          code: "custom",
          message: "Invalid JSON",
          input: value,
        });
        return z.NEVER;
      }
    })
    .pipe(armor)
    .optional()
    .describe(
      'JSON, e.g. {"helmet":{"head":"5797c77ccee3c04c3deed770595ea83ea1e84c9a4629b753af5d351c0cc11a74"},"chestplate":{"material":"leather","color":16711680,"enchanted":true}}'
    ),
});

export type Skull = (typeof SKULLS)[number];
export type WarlordsTeam = (typeof WARLORDS_TEAMS)[number];
export type WarlordsMountId = (typeof WARLORDS_MOUNT_IDS)[number];
export type ArmorPieceInput = z.infer<typeof armorPiece>;
export type ArmorInput = z.infer<typeof armor>;
export type SkinRenderOptions = Omit<z.output<typeof SkinRenderInput>, "uuid">;
export type KartRenderInput = z.output<typeof KartRenderInput>;
export type WarlordsRenderInput = z.output<typeof WarlordsRenderInput>;
export type WarlordsWeaponRenderInput = z.output<typeof WarlordsWeaponRenderInput>;
export type WarlordsMountRenderInput = z.output<typeof WarlordsMountRenderInput>;
export type SmashRenderInput = z.output<typeof SmashRenderInput>;

export const skin = {
  head: oc
    .meta(openapi({ method: "GET", path: "/skin/head" }))
    .input(
      UuidInput.extend({
        size: z.coerce.number().int().min(8).max(800).default(160).describe("The size of the head"),
      })
    )
    .output(type<Blob>()),

  render: oc
    .meta(openapi({ method: "GET", path: "/skin" }))
    .input(SkinRenderInput)
    .output(type<Blob>()),

  extrudedRender: oc
    .meta(openapi({ method: "GET", path: "/skin/extruded" }))
    .input(SkinRenderInput)
    .output(type<Blob>()),

  kart: oc
    .meta(openapi({ method: "GET", path: "/skin/kart" }))
    .input(KartRenderInput)
    .output(type<Blob>()),

  warlords: oc
    .meta(openapi({ method: "GET", path: "/skin/warlords" }))
    .input(WarlordsRenderInput)
    .output(type<Blob>()),

  warlordsWeapon: oc
    .meta(openapi({ method: "GET", path: "/skin/warlords/weapon" }))
    .input(WarlordsWeaponRenderInput)
    .output(type<Blob>()),

  warlordsMount: oc
    .meta(openapi({ method: "GET", path: "/skin/warlords/mount" }))
    .input(WarlordsMountRenderInput)
    .output(type<Blob>()),

  smash: oc
    .meta(openapi({ method: "GET", path: "/skin/smash" }))
    .input(SmashRenderInput)
    .output(type<Blob>()),

  textures: oc
    .meta(openapi({ method: "GET", path: "/skin/textures" }))
    .input(PlayerInput)
    .output(type<GetSkinTexturesResponse>()),
};
