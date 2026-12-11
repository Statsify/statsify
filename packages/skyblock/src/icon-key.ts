/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ItemTexture } from "#types";

// Hypixel's pack picks a dagger's attunement and a capsule's state by these.
export const MODEL_STATE = ["td_attune_mode", "model", "failed", "active"] as const;

const encodeModel = (model: string) =>
  btoa(model).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

function legacyKey(texture: ItemTexture) {
  if (texture.kind === "head") return `head-${texture.skin}`;
  const color = texture.color === undefined ? "" : `-${texture.color.toString(16)}`;
  return `item-${texture.id}-${texture.damage}${color}`;
}

export function iconKey(texture: ItemTexture): string {
  const key = `v2~${legacyKey(texture)}`;
  if (!texture.model) return key;

  const model = `${key}~${encodeModel(texture.model)}`;
  const state = MODEL_STATE.map((name) => texture.customData?.[name] ?? "");
  return state.every((value) => value === "") ? model : `${model}~${state.join("_")}`;
}
