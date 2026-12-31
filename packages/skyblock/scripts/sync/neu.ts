/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { removeFormatting, type APIData } from "@statsify/util";
import { parseStatName } from "#lore";
import type { Stats } from "#types";

// player_data.perks spells NEU's eagle_advantage as eagles_advantage.
const API_PERK_IDS: Record<string, string> = {
  eagle_advantage: "eagles_advantage",
};

export function readHotmLayout({ hotm }: APIData) {
  return Object.fromEntries(
    Object.entries<APIData>(hotm.perks).map(([id, { x, y, maxLevel }]) => [id, { x, y, maxLevel }])
  );
}

export function readEssenceShops(shops: APIData) {
  const maxLevels: APIData = {};

  for (const [shop, perks] of Object.entries<APIData>(shops)) {
    const type = shop.replace("ESSENCE_", "");
    maxLevels[type] = {};

    for (const [id, { costs }] of Object.entries<APIData>(perks)) {
      maxLevels[type][API_PERK_IDS[id] ?? id] = costs.length;
    }
  }

  // The wiki gives the Sun Gecko shop's one perk, which NEU lacks.
  maxLevels.SUN_GECKO = { blessing_of_time: 3 };

  return maxLevels;
}

// A heading's stats run until the next empty line.
function readPowerStats(lore: string[], headingAt: number) {
  const stats: Stats = {};

  for (const line of lore.slice(headingAt + 1, lore.indexOf("", headingAt))) {
    const [, value, name] = /^§.([+-][\d.]+)\S* (.+)$/.exec(line)!;
    const stat = parseStatName(name);

    if (!stat) throw new Error(`unknown power stone stat ${name}`);

    stats[stat] = Number(value);
  }

  return stats;
}

function readPowerStone(lore: string[]) {
  const text = lore.map(removeFormatting);
  const name = /unlock the (.+?) power\./.exec(text.join(" "))?.[1];
  const statsAt = text.findIndex((line) => /^At \d+ Accessory Power:$/.test(line));

  if (!name || statsAt === -1) return;

  const bonusAt = text.indexOf("Unique Power Bonus:");

  const power = {
    accessoryPower: Number(/\d+/.exec(text[statsAt])![0]),
    stats: readPowerStats(lore, statsAt),
    bonus: bonusAt === -1 ? {} : readPowerStats(lore, bonusAt),
  };

  return [name.toLowerCase().replaceAll(" ", "_"), power] as const;
}

export const readPowers = (items: APIData[]) =>
  Object.fromEntries(
    items.map(({ lore }) => readPowerStone(lore ?? [])).filter((stone) => stone !== undefined)
  );
