/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { queryOptions } from "@tanstack/react-query";

export interface ListBoard {
  field: string;
  name: string;
  // The words the filter also matches: the stat's word on the bot's cards and the board's aliases.
  terms?: string;
}

export interface ListGroup {
  key: string;
  game: string | null;
  name: string;
  /** The name in the game's colors, Minecraft-formatted. */
  formatted: string;
  leaderboards: ListBoard[];
}

export interface GroupSummary {
  key: string;
  game: string | null;
  name: string;
  formatted: string;
  count: number;
}

/**
 * Words people shorten, each also matching the words it stands for: a game ("bw", BedWars) or a stat ("fk", final
 * kills). The bot's joined spellings ("megawalls") stand for the site's spaced names. Kept here because no leaderboard
 * sets the schema's aliases yet. The game URLs read the same table (`gameKeysFor`).
 */
const ABBREVIATIONS: Record<string, string[]> = {
  ab: ["arena brawl"],
  bb: ["build battle", "beds broken"],
  bl: ["beds lost"],
  blitzsg: ["blitz sg"],
  bsg: ["blitz sg"],
  bw: ["bedwars"],
  cac: ["cops and crims"],
  cvc: ["cops and crims"],
  fd: ["final deaths"],
  fk: ["final kills"],
  gp: ["games played"],
  hns: ["hide and seek"],
  ks: ["killstreak"],
  lvl: ["level"],
  megawalls: ["mega walls"],
  mm: ["murder mystery"],
  mw: ["mega walls"],
  pb: ["paintball"],
  sh: ["smash heroes"],
  sheepwars: ["sheep wars"],
  speeduhc: ["speed uhc"],
  suhc: ["speed uhc"],
  sw: ["skywars"],
  tkr: ["turbo kart racers"],
  tnt: ["tnt games"],
  vz: ["vampirez"],
  woolgames: ["wool games"],
  woolwars: ["wool wars", "wool games"],
  ws: ["winstreak"],
  ww: ["wool wars", "wool games"],
  xp: ["exp"],
};

/** What a short name might be a game page's key for, as typed in a URL: "bw" is `bedwars`, "mm" `murdermystery`. */
export const gameKeysFor = (segment: string): string[] =>
  Object.hasOwn(ABBREVIATIONS, segment) ? [...new Set(ABBREVIATIONS[segment].map((full) => full.replaceAll(" ", "")))] : [];

function leaderboardMatcher(query: string): (text: string) => boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  return (text) => {
    const lower = text.toLowerCase();
    return words.every((word) => lower.includes(word) || ABBREVIATIONS[word]?.some((full) => lower.includes(full)));
  };
}

export function filterGroups(groups: ListGroup[], query: string): ListGroup[] {
  const matches = leaderboardMatcher(query);

  return groups
    .map((group) => ({
      ...group,
      leaderboards: group.leaderboards.filter(({ name, terms }) => matches(`${group.name} ${name} ${terms ?? ""}`)),
    }))
    .filter((group) => group.leaderboards.length > 0);
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };
const escapeHtml = (text: string) => text.replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

// The server renders this markup, and hydration keeps it as it is.
export const boardLinksHtml = (boards: ListBoard[], href: (field: string) => string): string =>
  boards
    .map(({ field, name }) => `<li><a href="${escapeHtml(href(field))}">${escapeHtml(name)}</a></li>`)
    .join("");

/** The list, fetched once per hash and kept for the page's life; a failed fetch leaves no data, so the next try refetches. */
export const leaderboardListQuery = (hash: string) =>
  queryOptions({
    queryKey: ["leaderboard-list", hash],
    queryFn: async (): Promise<ListGroup[]> => {
      const response = await fetch(`/leaderboards-${hash}.json`);
      if (!response.ok) throw new Error(`The leaderboard list answered ${response.status}`);
      return response.json() as Promise<ListGroup[]>;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

if (import.meta.vitest) {
  const { suite, expect, it } = import.meta.vitest;

  suite("leaderboardMatcher", () => {
    it("should need every word, as typed or as the words an abbreviation stands for", () => {
      const matches = leaderboardMatcher(" bw  fk ");
      expect(matches("BedWars Final Kills")).toBe(true);
      expect(matches("BedWars Overall bw fk")).toBe(true);
      expect(matches("BedWars Kills")).toBe(false);
      expect(leaderboardMatcher("")("anything")).toBe(true);
    });
  });
}
