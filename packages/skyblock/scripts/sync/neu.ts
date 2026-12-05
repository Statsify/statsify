/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { removeFormatting, type APIData } from "@statsify/util";
import type { PowerStat } from "#types";

type ReadJson = (path: string) => Promise<APIData>;

// player_data.perks spells NEU's eagle_advantage as eagles_advantage.
const API_PERK_IDS: Record<string, string> = {
  eagle_advantage: "eagles_advantage",
};

export async function readHotmLayout(readJson: ReadJson) {
  const { hotm } = await readJson("constants/hotmlayout.json");
  return Object.fromEntries(
    Object.entries<APIData>(hotm.perks).map(([id, { x, y, maxLevel }]) => [id, { x, y, maxLevel }])
  );
}

export async function readEssenceShops(readJson: ReadJson) {
  const shops = await readJson("constants/essenceshops.json");
  return {
    ...Object.fromEntries(
      Object.entries<APIData>(shops).map(([shop, perks]) => [
        shop.replace("ESSENCE_", ""),
        Object.fromEntries(
          Object.entries<APIData>(perks).map(([id, { costs }]) => [
            API_PERK_IDS[id] ?? id,
            costs.length,
          ])
        ),
      ])
    ),
    // The wiki gives the Sun Gecko shop's one perk, which NEU lacks.
    SUN_GECKO: { blessing_of_time: 3 },
  };
}

// A power stone's lore lists its Power's stats at a set accessory power.
function readPowerStone(lore: string[]) {
  const text = lore.map(removeFormatting);
  const name = /unlock the (.+?) power\./.exec(text.join(" "))?.[1];
  const statsAt = text.findIndex((line) => /^At \d+ Accessory Power:$/.test(line));
  if (!name || statsAt === -1) return;

  const bonusAt = text.indexOf("Unique Power Bonus:");
  const readStats = (at: number): PowerStat[] =>
    lore.slice(at + 1, lore.indexOf("", at)).map((line) => {
      const [, color, value, stat] = /^(§.)([+-][\d.]+)\S* (.+)$/.exec(line)!;
      return { name: stat, color, value: Number(value) };
    });

  const power = {
    accessoryPower: Number(/\d+/.exec(text[statsAt])![0]),
    stats: readStats(statsAt),
    bonus: bonusAt === -1 ? [] : readStats(bonusAt),
  };
  return [name.toLowerCase().replaceAll(" ", "_"), power] as const;
}

export const readPowers = (items: APIData[]) =>
  Object.fromEntries(
    items.map(({ lore }) => readPowerStone(lore ?? [])).filter((stone) => stone !== undefined)
  );
