/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const convertColorCodes = (content: string) =>
  content
    .replaceAll(String.raw`\&`, "󰀀")
    .replaceAll(/&(?=[\da-fk-oru]|#[\dA-Fa-f]{6}|\^\d\^)/g, "§")
    .replaceAll("󰀀", "&");
