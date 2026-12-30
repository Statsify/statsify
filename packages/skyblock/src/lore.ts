/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PLAYER_STATS, type PlayerStat, type StatValue, type Stats } from "#types";
import { prettify, removeFormatting } from "@statsify/util";
import { add } from "@statsify/math";

// The 1.8 font lacks the stat glyphs from Hypixel's pack.
const STAT_GLYPHS: Record<string, [glyph: string, symbol: string]> = {
  attackSpeed: ["\uE001", "⚔"],
  abilityDamage: ["\uE002", "๑"],
  intelligence: ["\uE003", "✎"],
  manaRegen: ["\uE004", "⚡"],
  breakingPower: ["\uE005", "Ⓟ"],
  coldResistance: ["\uE006", "❄"],
  critDamage: ["\uE007", "☠"],
  defense: ["\uE008", "❈"],
  doubleHookChance: ["\uE009", "⚓"],
  ferocity: ["\uE00B", "⫽"],
  fishingSpeed: ["\uE00C", "☂"],
  strength: ["\uE00D", "❁"],
  fuel: ["\uE00E", "♢"],
  gemstoneSpread: ["\uE00F", "▚"],
  health: ["\uE010", "❤"],
  healthRegen: ["\uE011", "❣"],
  heatResistance: ["\uE012", "♨"],
  petGrowth: ["\uE013", "♣"],
  mending: ["\uE014", "☄"],
  miningSpeed: ["\uE015", "⸕"],
  miningSpread: ["\uE016", "▚"],
  overflow: ["\uE017", "ʬ"],
  pests: ["\uE018", "ൠ"],
  bonusPestChance: ["\uE019", "ൠ"],
  magicFind: ["\uE01A", "✯"],
  pressureResistance: ["\uE01B", "❍"],
  pristine: ["\uE01C", "✧"],
  respiration: ["\uE01D", "⚶"],
  riftDamage: ["\uE01E", "❁"],
  riftHearts: ["\uE01F", "❤"],
  riftTime: ["\uE020", "ф"],
  seaCreatureChance: ["\uE021", "α"],
  speed: ["\uE022", "✦"],
  sweep: ["\uE023", "∮"],
  swingRange: ["\uE024", "Ⓢ"],
  treasureChance: ["\uE025", "⛃"],
  trueDefense: ["\uE027", "❂"],
  vitality: ["\uE028", "♨"],
  trophyChance: ["\uE02A", "♔"],
  overbloom: ["\uE02B", "☀"],
  critChance: ["\uE02C", "☣"],
  damage: ["\uE050", "❁"],
  farmingFortune: ["\uE051", "☘"],
  miningFortune: ["\uE053", "☘"],
  foragingFortune: ["\uE054", "☘"],
  fragged: ["\uE068", "⚚"],
  tracking: ["\uE077", "❃"],
};

const SYMBOLS = new Map(Object.values(STAT_GLYPHS));

// Obfuscated text runs until a color code or §r.
const OBFUSCATED = /§k(?:[^§]|§[k-o])*/gi;

// Our renderer needs a §r where 1.8 clears formatting at a color code.
const FORMATTING_BEFORE_COLOR = /§[k-o](?:[^§]|§[k-o])*(?=§[\da-f])/gi;

// A dropped glyph takes the space after it, or before it ahead of punctuation.
const UNMAPPED_GLYPH = /(?<=(?:^|\s)(?:§.)*)\p{Co} | \p{Co}(?=(?!§)\p{P})|\p{Co}/gu;

const NEEDS_NORMALIZING = /§[k-o]|\p{Co}/iu;

export function normalizeItemText(text: string) {
  if (!NEEDS_NORMALIZING.test(text)) return text;

  return text
    .replaceAll(OBFUSCATED, "")
    .replaceAll(FORMATTING_BEFORE_COLOR, "$&§r")
    .replaceAll(/\p{Co}/gu, (glyph) => SYMBOLS.get(glyph) ?? glyph)
    .replaceAll(UNMAPPED_GLYPH, "");
}

const STAT_NAMES = new Map<string, PlayerStat>();

for (const stat of PLAYER_STATS) {
  STAT_NAMES.set(prettify(stat.id), stat.id);
  if (!("aliases" in stat)) continue;

  for (const alias of stat.aliases) STAT_NAMES.set(alias, stat.id);
}

export const parseStatName = (name: string) => STAT_NAMES.get(name);

export function sumStats(all: Iterable<Stats>): Stats {
  const sum: Stats = {};

  for (const stats of all) {
    for (const [stat, value] of Object.entries(stats) as [PlayerStat, number][]) {
      sum[stat] = add(sum[stat] ?? 0, value);
    }
  }

  return sum;
}

export const scaleStats = (stats: Stats, factor: number): Stats =>
  Object.fromEntries(Object.entries(stats).map(([stat, value]) => [stat, value * factor]));

const parseAmount = (text: string) => Number(text.replaceAll(",", ""));

const STAT_LINE = /^([A-Z][\w' ]*): ([+-][\d,.]+)%?(?: |$)/;

const PIECE_BONUS = /^Piece Bonus: \+([\d,.]+)(\S+)$/;

const STAT_REWARD =
  /([+-][\d,.]+)(?:➜([\d,.]+))?%?[^\s\w]*(?: [^\s\w])? ([A-Z][\w']*(?: [A-Z][\w']*)*)/g;

// The total before the brackets counts the reforge, gems and enchantments.
export function parseStatLine(line: string): StatValue | undefined {
  const match = STAT_LINE.exec(removeFormatting(line));

  if (!match) return undefined;

  const stat = parseStatName(match[1]);

  return stat && { stat, value: parseAmount(match[2]) };
}

const DUNGEON_VALUE = "§8(+";

// Outside a dungeon, a dungeon item's stat lines end with its higher value inside one.
export function hasDungeonStats(lore: string[]) {
  const stats = lore.filter((line) => parseStatLine(line));

  return (
    stats.length > 0 &&
    removeFormatting(lore.at(-1)!).includes(" DUNGEON ") &&
    !stats.some((line) => line.includes(DUNGEON_VALUE))
  );
}

const GRANT_TERM = /^(?:([+-][\d,.]+)[^\s\w%]? )?(?:[^\s\w] )?([A-Z][\w']*(?: [A-Z][\w']*)*)$/;

// An attribute's level I lore can grant stats, as in "Grants +0.5 Magic Find."
export function readAttributeGrants(lore: string[]) {
  const lines = lore.slice(1).map((line) => removeFormatting(normalizeItemText(line)).trim());
  const end = lines.findIndex((line) => line.endsWith(".")) + 1;
  const sentence = lines.slice(0, end).join(" ").replaceAll(/\s+/g, " ");
  // A "which" clause only describes the stat.
  const list = /^Grants (.+?)(?: which [^.]+)?\.$/.exec(sentence)?.[1];

  if (!list) return;

  const grants: StatValue[] = [];
  // One amount covers the stats after it, as in "+1 ☘ Mining, ☘ Farming".
  let value: number | undefined;

  for (const term of list.split(/,? and |, /)) {
    const match = GRANT_TERM.exec(term);

    if (!match) return;

    const [, amount, name] = match;

    if (amount) value = parseAmount(amount);

    const stat = parseStatName(name);

    // A conditional grant, like one against some mobs, gives no stats.
    if (!stat || value === undefined) return;
    grants.push({ stat, value });
  }

  return grants;
}

const CONDITION = /\b(?:against|while|when)\b/;

const LEADING_STAT_NAME = /^[A-Z][\w']*(?: [A-Z][\w']*)*/;

// A bonus line names its stat only by symbol, after a description that names it.
function parsePieceBonus(line: string, description: string): StatValue | undefined {
  const match = PIECE_BONUS.exec(line);

  if (!match || CONDITION.test(description)) return undefined;

  const [, amount, symbol] = match;
  const afterSymbol = description.split(`${symbol} `)[1] ?? "";
  const name = LEADING_STAT_NAME.exec(afterSymbol)?.[0] ?? "";
  const stat = parseStatName(name);

  return stat && { stat, value: parseAmount(amount) };
}

export function parsePieceBonuses(lore: string[]): StatValue[] {
  const bonuses: StatValue[] = [];
  let description: string[] = [];

  for (const formatted of lore) {
    const line = removeFormatting(formatted);

    if (!line.startsWith("Piece Bonus:")) {
      description.push(line);
      continue;
    }

    const bonus = parsePieceBonus(line, description.join(" "));

    if (bonus) bonuses.push(bonus);
    description = [];
  }

  return bonuses;
}

// A running total like "+56➜60 ☘ Farming Fortune" gives what the step adds.
export function parseStatRewards(text: string): StatValue[] {
  const rewards: StatValue[] = [];

  for (const [, from, to, name] of removeFormatting(text).matchAll(STAT_REWARD)) {
    const stat = parseStatName(name);

    if (!stat) continue;

    const value = to === undefined ? parseAmount(from) : parseAmount(to) - parseAmount(from);
    rewards.push({ stat, value });
  }

  return rewards;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("hasDungeonStats", () => {
    const rarity = "§6§lLEGENDARY DUNGEON BOOTS";

    it("should find a dungeon item without its gray dungeon value", () => {
      expect(hasDungeonStats(["§7Health: §c+2,008.3 §e(+60)", "", rarity])).toBe(true);
      expect(hasDungeonStats(["§7Health: §c+316.5 §e(+60) §8(+1,932.8)", "", rarity])).toBe(false);
    });

    it("should skip an item with no stats or not from dungeons", () => {
      expect(hasDungeonStats(["§7Stuff", rarity])).toBe(false);
      expect(hasDungeonStats(["§7Health: §c+380.96 §e(+60)", "§6§lLEGENDARY BOOTS"])).toBe(false);
    });
  });

  suite("normalizeItemText", () => {
    it("should draw stat glyphs as their 1.8 symbols", () => {
      expect(normalizeItemText("§7Grants §c+5\uE010 Health §7and §a\uE008 Defense§7.")).toBe(
        "§7Grants §c+5❤ Health §7and §a❈ Defense§7."
      );
    });

    it("should drop a glyph with no symbol and its space", () => {
      expect(normalizeItemText("§7Grants §d+3\uE05B Hunting Fortune§7.")).toBe(
        "§7Grants §d+3 Hunting Fortune§7."
      );
      expect(normalizeItemText("§7taken from §2\uE084 Undead §7mobs")).toBe(
        "§7taken from §2Undead §7mobs"
      );
    });

    it("should reset formatting before a color code", () => {
      expect(normalizeItemText("§d§lUltimate Wise V§9, §9Champion X")).toBe(
        "§d§lUltimate Wise V§r§9, §9Champion X"
      );
    });

    it("should drop obfuscated text", () => {
      expect(normalizeItemText("§d§l§ka§r §d§lMYTHIC ACCESSORY §d§l§ka")).toBe(
        "§d§l§r §d§lMYTHIC ACCESSORY §r§d§l"
      );
      expect(normalizeItemText("§6§LEPIC §9§KX§9 Shard")).toBe("§6§LEPIC §r§9§9 Shard");
    });
  });

  suite("parseStatLine", () => {
    it("should read the item's total for the stat", () => {
      expect(parseStatLine("§7Health: §c+125")).toEqual({
        stat: "health",
        value: 125,
      });
      expect(parseStatLine("§7Intelligence: §b+1,124 §9(+100) §d(+24)")).toEqual({
        stat: "intelligence",
        value: 1124,
      });
      expect(parseStatLine("§7Speed: §c-5")).toEqual({
        stat: "speed",
        value: -5,
      });
    });

    it("should read percents and older names", () => {
      expect(parseStatLine("§7Sea Creature Chance: §3+0.25% §9(+0.25%)")).toEqual({
        stat: "sea_creature_chance",
        value: 0.25,
      });
      expect(parseStatLine("§7Bonus Attack Speed: §c+3%")).toEqual({
        stat: "attack_speed",
        value: 3,
      });
    });

    it("should skip stats a player doesn't have and other lines", () => {
      expect(parseStatLine("§7Damage: §c+120")).toBeUndefined();
      expect(parseStatLine("§7Grants §c+5❤ Health §7and §a+2❈ Defense§7.")).toBeUndefined();
    });
  });

  suite("parsePieceBonuses", () => {
    it("should name the stat from the bonus's description", () => {
      const salesperson = [
        "§7Piece Bonus: §6Salesperson",
        "§7Complete Garden Visitor Offers to",
        "§7gain §6☘ Farming Fortune§7.",
        "§7Piece Bonus: §6+15☘",
      ];
      expect(parsePieceBonuses(salesperson)).toEqual([{ stat: "farming_fortune", value: 15 }]);
    });

    it("should skip a bonus against some mobs", () => {
      const lore = ["§7Kill Spiders to accumulate defense against them", "§7Piece Bonus: §a+215❈"];
      expect(parsePieceBonuses(lore)).toEqual([]);
    });
  });

  suite("readAttributeGrants", () => {
    it("should give each stat in the list the amount before it", () => {
      const ultimateDna = [
        "§6Ultimate DNA I",
        "§7Grants §6+1 \uE053 Mining Fortune§7, §6\uE051",
        "§6Farming Fortune§7, and §6\uE054 Foraging",
        "§6Fortune§7.",
        "",
      ];
      expect(readAttributeGrants(ultimateDna)).toEqual([
        { stat: "mining_fortune", value: 1 },
        { stat: "farming_fortune", value: 1 },
        { stat: "foraging_fortune", value: 1 },
      ]);
    });

    it("should skip a grant against some mobs or one that isn't a stat", () => {
      const blazingResistance = [
        "§6Blazing Resistance I",
        "§7Grants §a+4 \uE008 Defense §7against §4\uE07C",
        "§4Infernal §7mobs.",
      ];
      expect(readAttributeGrants(blazingResistance)).toBeUndefined();
      expect(
        readAttributeGrants([
          "§6Accessory Size I",
          "§7Grants §a+1 §7extra §aAccessory Bag",
          "§7slots.",
        ])
      ).toBeUndefined();
    });
  });

  suite("parseStatRewards", () => {
    it("should read every stat in the text", () => {
      expect(parseStatRewards("§7Grants §c+30❁ Strength§7 and §f+20✦ Speed§7.")).toEqual([
        { stat: "strength", value: 30 },
        { stat: "speed", value: 20 },
      ]);
      expect(parseStatRewards("+0.5%☣ Crit Chance")).toEqual([{ stat: "crit_chance", value: 0.5 }]);
    });

    it("should give what a running total's step adds", () => {
      const text = "Farmhand XV   Grants +56➜60 ☘ Farming Fortune, which increases";
      expect(parseStatRewards(text)).toEqual([{ stat: "farming_fortune", value: 4 }]);
    });

    it("should skip rewards that aren't stats", () => {
      expect(parseStatRewards("+100 Coins")).toEqual([]);
    });
  });
}
