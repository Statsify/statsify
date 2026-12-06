/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PlayerInput, UuidInput } from "./inputs.ts";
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

const queryAngle = (limit: number, fallback?: number) => {
  const angle = z.coerce.number().min(-limit).max(limit);
  // OpenAPI drops a default set on the transform, so it goes on the number
  const documented = fallback === undefined ? angle : angle.meta({ default: fallback });

  // An empty value keeps the default, where z.coerce.number() reads "" as 0
  return z
    .literal("")
    .transform(() => undefined)
    .or(documented)
    .optional();
};

const MIN_SCENE_SIZE = 64;
const MAX_SCENE_SIZE = 1024;

const sceneSize = (fallback: number) =>
  z.coerce
    .number()
    .int()
    .min(MIN_SCENE_SIZE)
    .max(MAX_SCENE_SIZE)
    .optional()
    .meta({ default: fallback });

const sceneCamera = (camera: { yaw: number; pitch: number; width: number; height: number }) =>
  z.object({
    yaw: queryAngle(Math.PI * 2, camera.yaw).describe(
      "Camera angle around the scene in radians: 0 faces the front, π the back"
    ),
    pitch: queryAngle(Math.PI / 2, camera.pitch).describe(
      "Camera angle above the horizon in radians"
    ),
    width: sceneSize(camera.width),
    height: sceneSize(camera.height),
  });

export const KART_CAMERA = {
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

const SkinRenderInput = UuidInput.extend({
  yaw: queryAngle(Math.PI * 2).describe(
    "Camera angle around the player in radians: 0 faces the front, π the back"
  ),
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
export type ArmorPieceInput = z.infer<typeof armorPiece>;
export type ArmorInput = z.infer<typeof armor>;
export type SkinRenderOptions = Omit<z.output<typeof SkinRenderInput>, "uuid">;
export type KartRenderInput = z.output<typeof KartRenderInput>;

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

  textures: oc
    .meta(openapi({ method: "GET", path: "/skin/textures" }))
    .input(PlayerInput)
    .output(type<GetSkinTexturesResponse>()),
};
