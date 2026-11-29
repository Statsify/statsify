/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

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
  leaderboards: ListBoard[];
}

export interface GroupSummary {
  key: string;
  game: string | null;
  name: string;
  count: number;
}

// No leaderboard sets the schema's aliases yet, so the filter knows these
// itself.
const ABBREVIATIONS: Record<string, string[]> = {
  ab: ["arena brawl"],
  bb: ["build battle", "beds broken"],
  bl: ["beds lost"],
  bsg: ["blitzsg"],
  bw: ["bedwars"],
  cac: ["cops and crims"],
  cvc: ["cops and crims"],
  fd: ["final deaths"],
  fk: ["final kills"],
  gp: ["games played"],
  hns: ["hide and seek"],
  ks: ["killstreak"],
  lvl: ["level"],
  mm: ["murder mystery"],
  mw: ["megawalls"],
  pb: ["paintball"],
  sh: ["smash heroes"],
  suhc: ["speeduhc"],
  sw: ["skywars"],
  tkr: ["turbo kart racers"],
  vz: ["vampirez"],
  ws: ["winstreak"],
  ww: ["wool wars", "woolwars"],
  xp: ["exp"],
};

function leaderboardMatcher(query: string): (text: string) => boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  return (text) => {
    const lower = text.toLowerCase();
    return words.every(
      (word) =>
        lower.includes(word) ||
        ABBREVIATIONS[word]?.some((full) => lower.includes(full)),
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

const fetched = new Map<string, Promise<ListGroup[]>>();

export function fetchLeaderboardList(hash: string): Promise<ListGroup[]> {
  let list = fetched.get(hash);

  if (!list) {
    list = fetch(`/leaderboards-${hash}.json`).then((response) => {
      if (!response.ok)
        throw new Error(`The leaderboard list answered ${response.status}`);
      return response.json() as Promise<ListGroup[]>;
    });
    list.catch(() => fetched.delete(hash));
    fetched.set(hash, list);
  }

  return list;
}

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
