/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const COMPONENT_LIFETIME = 300_000;

export interface CustomId {
  route: string;
  ownerId: string;
  values: string[];
}

export function createCustomId(route: string, ownerId: string, ...values: (string | number)[]) {
  return [route, ownerId, ...values].join(":");
}

export function parseCustomId(customId: string): CustomId {
  const [route, ownerId, ...values] = customId.split(":");
  return { route, ownerId, values };
}
