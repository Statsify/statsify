/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const IMAGE_VARIANTS = {
  og: { width: 808, height: 540 },
  // The Hypixel Forums cut signatures off at 200 px tall.
  sig: { width: 600, height: 200 },
  card: { width: 808, height: 540 },
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;

export interface RenderRequest {
  card: "general";
  variant: ImageVariant;
  player: Record<string, unknown>;
  guild: Record<string, unknown> | null;
  updatedAt: number;
  // The skin comes as PNG bytes, since the worker never talks to the API.
  skin: Uint8Array;
}
