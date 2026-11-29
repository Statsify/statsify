/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DUELS, shapeAt } from "@statsify/catalog";
import { DUELS_MODES } from "@statsify/schemas";
import { type PageEntry, submodeOptions } from "./layout.js";

// Titles are part of Duels Overall's page.
const getDuelsSubmodes = (mode: string) =>
  mode === "overall"
    ? []
    : submodeOptions(
        DUELS_MODES.getModes().find(({ api }) => api === mode)?.submodes ?? [],
      );

export const DUELS_PAGE: PageEntry = {
  game: DUELS,
  unread: ["scheme", "icon"],
  modes: DUELS_MODES.getApiModes().map((key) => {
    const submodes = getDuelsSubmodes(key);
    return submodes.length > 0 ? { key, submodes } : { key };
  }),
  mostPlayed: {
    place: (mode) => {
      if (shapeAt(DUELS, `${mode}.overall`)) return `${mode}.overall`;
      const submodes = getDuelsSubmodes(mode).map(
        ({ key }) => `${mode}.${key}`,
      );
      return submodes.length > 0 ? submodes : mode;
    },
  },
};
