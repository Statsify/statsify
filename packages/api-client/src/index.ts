/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export * from "./api.service.ts";
export * from "./constants.ts";
export * from "./exceptions/index.ts";
export * from "./responses/index.ts";
export type { SkyBlockSection } from "@statsify/skyblock";

export const GUILD_ID_REGEX = /^(?=[\da-f]{24}$)(\d+[a-f]|[a-f]+\d)/i;
