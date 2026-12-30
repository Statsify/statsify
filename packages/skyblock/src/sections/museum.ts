/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { ItemsResource } from "#types";
import type { APIData } from "@statsify/util";

export interface MuseumView {
  value: number;
  appraisal: boolean;
  itemsDonated: number;
  specialItems: number;
  donated: { category: string; count: number }[];
}

export function getMuseum(museum: APIData | undefined, items: ItemsResource): MuseumView | null {
  if (!museum?.items && !museum?.special) return null;

  const donations = Object.keys(museum.items ?? {});
  const counts = new Map<string, number>();

  for (const id of donations) {
    const category = items.museum[id];
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }

  return {
    value: museum.value ?? 0,
    appraisal: museum.appraisal ?? false,
    itemsDonated: donations.length,
    specialItems: museum.special?.length ?? 0,
    donated: [...counts]
      .map(([category, count]) => ({ category, count }))
      .toSorted((a, b) => b.count - a.count),
  };
}
