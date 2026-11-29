/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ClassMetadata, METADATA_KEY, Warlords } from "@statsify/schemas";
import type { PageEntry } from "./layout.js";
import {
  WARLORDS,
  WARLORDS_CLASSES,
  WARLORDS_SPECS,
  getChildClasses,
} from "@statsify/catalog";

/**
 * Each class's schema type, whose metadata names its specs (`@Field`
 * leaderboard names the bot doesn't localize).
 */
const CLASS_TYPES = Object.fromEntries(getChildClasses(Warlords));

const specName = (mode: string, spec: string) =>
  (
    Reflect.getMetadata(
      METADATA_KEY,
      CLASS_TYPES[mode].prototype,
    ) as ClassMetadata
  )[spec].leaderboard.name;

export const WARLORDS_PAGE: PageEntry = {
  game: WARLORDS,
  selected: ({ warlords }) => warlords.class,
  // A class's games are the game modes' too, so the classes compete among
  // themselves.
  mostPlayed: { among: WARLORDS_CLASSES },
  // Each class's spec names, in the card's order.
  lists: Object.fromEntries(
    WARLORDS_CLASSES.map((mode) => [
      mode,
      WARLORDS_SPECS.map((spec) => specName(mode, spec)),
    ]),
  ),
};
