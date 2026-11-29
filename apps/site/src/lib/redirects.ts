/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE } from "~/i18n/locales";

const PATREON = "https://patreon.com/statsify";

const AUTHORIZE =
  "https://discord.com/oauth2/authorize?client_id=718827787422793820";

// Discord's user install, so the bot's commands work anywhere a user is.
const ADD_APP_URL = `${AUTHORIZE}&integration_type=1&scope=applications.commands`;

const REDIRECTS: Readonly<Record<string, string>> = {
  "/invite": `${AUTHORIZE}&scope=applications.commands%20bot&permissions=412384021568`,
  "/invite-user": ADD_APP_URL,
  "/discord": "https://discord.gg/5VgxMQY",
  "/support": "https://discord.gg/ZnV3VcHyEJ",
  "/premium": PATREON,
  "/patreon": PATREON,
  "/donate": PATREON,
  "/github": "https://github.com/Statsify/statsify",
  "/twitter": "https://twitter.com/statsifybot",
  "/youtube": "https://youtube.com/@statsifybot",
  "/terms":
    "https://j4cobi.notion.site/Statsify-Terms-of-Service-0482207df97f4f41909594241cd0b381",
  "/privacy":
    "https://j4cobi.notion.site/Statsify-Privacy-Policy-2e636dcacf1e4237b35d7d2ce2d53613",
  "/translate": "https://crowdin.com/project/statsify",
};

// Next matched its Bingo URLs in any case, so these still do.
const LEGACY_PLAYERS = /^\/players(?:\/([^/]+)(?:\/general(?:\/bingo)?)?)?$/i;

const SHORT_PLAYER = /^\/p\/([^/]+)$/;

export function redirectFor(pathname: string): string | undefined {
  // A plain `/\/+$/` is quadratic on a path of thousands of slashes.
  const path =
    pathname.length > 1 ? pathname.replace(/(?<!\/)\/+$/, "") : pathname;

  // Answering before the router takes `/en-US/x/` to `/x` in one redirect, not
  // two.
  const english = `/${DEFAULT_LOCALE}`;
  if (path === english || path.startsWith(`${english}/`))
    return sitePath(path.slice(english.length));

  // Next matched the vanity links in any case (`/Discord`), so they still do.
  const vanity = REDIRECTS[path.toLowerCase()];
  if (vanity) return vanity;

  const players = LEGACY_PLAYERS.exec(path);
  if (players) return players[1] ? `/player/${players[1]}/bingo` : "/bingo";

  const short = SHORT_PLAYER.exec(path);
  if (short) return `/player/${short[1]}`;

  // Any other trailing slash too: a 301 with the other redirects' cache headers
  // rather than the router's 307.
  return path === pathname ? undefined : sitePath(path);
}

// Browsers read a backslash as a slash, so `/\evil.example` would leave the
// site.
function sitePath(path: string): string {
  return path.replace(/^[\\/]*/, "/");
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("redirectFor", () => {
    it("should map every old Bingo URL", () => {
      expect(redirectFor("/players")).toBe("/bingo");
      expect(redirectFor("/players/")).toBe("/bingo");
      expect(redirectFor("/players/j4cobi")).toBe("/player/j4cobi/bingo");
      expect(redirectFor("/players/j4cobi/general")).toBe(
        "/player/j4cobi/bingo",
      );
      expect(redirectFor("/players/j4cobi/general/bingo")).toBe(
        "/player/j4cobi/bingo",
      );
      expect(redirectFor("/Players/J4cobi")).toBe("/player/J4cobi/bingo");
      expect(redirectFor("/players/j4cobi/other")).toBeUndefined();
    });

    it("should shorten /p/:name to the player page", () => {
      expect(redirectFor("/p/j4cobi")).toBe("/player/j4cobi");
      expect(redirectFor("/p/j4cobi/")).toBe("/player/j4cobi");
      expect(redirectFor("/p")).toBeUndefined();
      expect(redirectFor("/p/j4cobi/bingo")).toBeUndefined();
    });

    it("should answer the vanity links and nothing else", () => {
      expect(redirectFor("/discord")).toBe("https://discord.gg/5VgxMQY");
      expect(redirectFor("/discord/")).toBe("https://discord.gg/5VgxMQY");
      expect(redirectFor("/")).toBeUndefined();
      expect(redirectFor("/player/j4cobi/bingo")).toBeUndefined();
      expect(redirectFor("/DISCORD/")).toBe("https://discord.gg/5VgxMQY");
    });

    it("should drop the English prefix and a trailing slash without leaving the site", () => {
      expect(redirectFor("/en-US")).toBe("/");
      expect(redirectFor("/en-US/leaderboards/")).toBe("/leaderboards");
      expect(redirectFor("/en-US//evil.example/x")).toBe("/evil.example/x");
      expect(redirectFor("/en-US/\\evil.example")).toBe("/evil.example");
      expect(redirectFor("/player/j4cobi/")).toBe("/player/j4cobi");
    });
  });
}
