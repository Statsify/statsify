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
  // The words the filter also matches: the stat's word on the bot's cards and
  // the board's aliases.
  terms?: string;
}

export interface ListGroup {
  key: string;
  game: string | null;
  name: string;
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

// The search reads an alias as its game's name, and the URLs as that name
// without spaces.
const GAME_ALIASES: Partial<Record<string, string>> = {
  ab: "arena brawl",
  bb: "build battle",
  bsg: "blitz sg",
  bw: "bedwars",
  cac: "cops and crims",
  cvc: "cops and crims",
  mm: "murder mystery",
  mw: "mega walls",
  pb: "paintball",
  sh: "smash heroes",
  suhc: "speed uhc",
  sw: "skywars",
  tkr: "turbo kart racers",
  tnt: "tnt games",
  vz: "vampirez",
  woolwars: "wool games",
  ww: "wool games",
};

// No leaderboard sets the schema's aliases yet, so the search keeps its own.
const SEARCH_TERMS: Partial<Record<string, string[]>> = {
  bb: ["beds broken"],
  bl: ["beds lost"],
  blitzsg: ["blitz sg"],
  fd: ["final deaths"],
  fk: ["final kills"],
  gp: ["games played"],
  hns: ["hide and seek"],
  ks: ["killstreak"],
  lvl: ["level"],
  megawalls: ["mega walls"],
  sheepwars: ["sheep wars"],
  speeduhc: ["speed uhc"],
  woolgames: ["wool games"],
  woolwars: ["wool wars"],
  ws: ["winstreak"],
  ww: ["wool wars"],
  xp: ["exp"],
};

const aliasedGameName = (segment: string): string | undefined =>
  Object.hasOwn(GAME_ALIASES, segment) ? GAME_ALIASES[segment] : undefined;

export const getAliasedGameKey = (segment: string): string | undefined =>
  aliasedGameName(segment)?.replaceAll(" ", "");

function leaderboardMatcher(query: string): (text: string) => boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const expansions = words.map((word) => {
    const terms = Object.hasOwn(SEARCH_TERMS, word) ? SEARCH_TERMS[word]! : [];
    const name = aliasedGameName(word);
    return name ? [...terms, name] : terms;
  });

  return (text) => {
    const lower = text.toLowerCase();
    return words.every(
      (word, index) =>
        lower.includes(word) ||
        expansions[index].some((full) => lower.includes(full)),
    );
  };
}

export function filterGroups(groups: ListGroup[], query: string): ListGroup[] {
  const matches = leaderboardMatcher(query);

  return groups
    .map((group) => ({
      ...group,
      leaderboards: group.leaderboards.filter(({ name, terms }) =>
        matches(`${group.name} ${name} ${terms ?? ""}`),
      ),
    }))
    .filter((group) => group.leaderboards.length > 0);
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
};
const escapeHtml = (text: string) =>
  text.replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

// The server renders this markup, and hydration keeps it as it is.
export const boardLinksHtml = (
  boards: ListBoard[],
  href: (field: string) => string,
): string =>
  boards
    .map(
      ({ field, name }) =>
        `<li><a href="${escapeHtml(href(field))}">${escapeHtml(name)}</a></li>`,
    )
    .join("");

// A failed fetch leaves no data, so the next try refetches.
export const leaderboardListQuery = (hash: string) =>
  queryOptions({
    queryKey: ["leaderboard-list", hash],
    queryFn: async (): Promise<ListGroup[]> => {
      const response = await fetch(`/leaderboards-${hash}.json`);
      if (!response.ok)
        throw new Error(`The leaderboard list answered ${response.status}`);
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
      expect(leaderboardMatcher("mm")("Daily Murder Mystery Quests")).toBe(
        true,
      );
      expect(leaderboardMatcher("zzz")("General Coins")).toBe(false);
      expect(leaderboardMatcher("")("anything")).toBe(true);
    });
  });
}
