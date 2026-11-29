/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type ClassMetadata,
  METADATA_KEY,
  WarlordsMage,
  WarlordsPaladin,
  WarlordsShaman,
  WarlordsWarrior,
} from "@statsify/schemas";
import type { PageEntry } from "./layout.js";
import { WARLORDS, WARLORDS_CLASSES, WARLORDS_SPECS } from "@statsify/catalog";

const CLASS_TYPES: Record<string, { prototype: object }> = {
  mage: WarlordsMage,
  warrior: WarlordsWarrior,
  paladin: WarlordsPaladin,
  shaman: WarlordsShaman,
};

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
  // Class totals overlap the game mode totals.
  mostPlayed: { among: WARLORDS_CLASSES },
  lists: Object.fromEntries(
    WARLORDS_CLASSES.map((mode) => [
      mode,
      WARLORDS_SPECS.map((spec) => specName(mode, spec)),
    ]),
  ),
};
