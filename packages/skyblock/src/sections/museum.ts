/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ItemsResource, MUSEUM_MILESTONES } from "#types";
import type { APIData } from "@statsify/util";

export interface MuseumView {
  value: number;
  appraisal: boolean;
  itemsDonated: number;
  specialItems: number;
  // Every category is listed, most donated first.
  donated: MuseumCategory[];
  xp: number;
  // maxXp is what every key in the items resource pays.
  maxXp: number;
  milestone: number;
}

// An item counts as donated once it or an upgrade up its chain is.
interface MuseumCategory {
  category: string;
  count: number;
  total: number;
}

const XP_PER_MILESTONE = 100;

// Donating an item's upgrade counts as donating the item.
function isDonated(key: string, donated: Set<string>, museum: ItemsResource["museum"]) {
  const seen = new Set<string>();
  let at: string | undefined = key;

  while (at !== undefined && !seen.has(at)) {
    if (donated.has(at)) return true;
    seen.add(at);
    at = museum[at]?.upgrade;
  }

  return false;
}

function getMuseumCategories(donated: Set<string>, museum: ItemsResource["museum"]) {
  const categories = new Map<string, MuseumCategory>();
  let xp = 0;
  let maxXp = 0;

  for (const [key, entry] of Object.entries(museum)) {
    const category = categories.get(entry.category) ?? {
      category: entry.category,
      count: 0,
      total: 0,
    };

    category.total++;
    maxXp += entry.xp;
    if (isDonated(key, donated, museum)) {
      category.count++;
      xp += entry.xp;
    }

    categories.set(entry.category, category);
  }

  return {
    categories: [...categories.values()].toSorted((a, b) => b.count - a.count),
    xp,
    maxXp,
  };
}

export function getMuseum(museum: APIData | undefined, items: ItemsResource): MuseumView | null {
  if (!museum?.items && !museum?.special) return null;

  const donations = Object.keys(museum.items ?? {});
  const { categories, xp, maxXp } = getMuseumCategories(new Set(donations), items.museum);

  return {
    value: museum.value ?? 0,
    appraisal: museum.appraisal ?? false,
    itemsDonated: donations.length,
    specialItems: museum.special?.length ?? 0,
    donated: categories,
    xp,
    maxXp,
    milestone: Math.min(Math.floor(xp / XP_PER_MILESTONE), MUSEUM_MILESTONES),
  };
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getMuseumCategories", () => {
    it("should count an item whose upgrade, or its upgrade's upgrade, is donated", () => {
      const museum = {
        KNIFE: { category: "FARMING", xp: 4, upgrade: "KNIFE_2" },
        KNIFE_2: { category: "FARMING", xp: 5, upgrade: "KNIFE_3" },
        KNIFE_3: { category: "FARMING", xp: 6 },
        HOE: { category: "FARMING", xp: 2 },
        SWORD: { category: "COMBAT", xp: 3 },
      };

      expect(getMuseumCategories(new Set(["KNIFE_3"]), museum)).toEqual({
        categories: [
          { category: "FARMING", count: 3, total: 4 },
          { category: "COMBAT", count: 0, total: 1 },
        ],
        xp: 15,
        maxXp: 20,
      });
    });
  });
}
