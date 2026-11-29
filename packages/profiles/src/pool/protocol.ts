/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const IMAGE_VARIANTS = {
  og: { width: 808, height: 540 },
  // The Hypixel Forums cut signatures off at 200 px tall.
  sig: { width: 600, height: 200 },
  card: { width: 808, height: 540 },
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;

// Each size fits the largest version of the card we measured.
export const GAME_CARD_SIZES = {
  bedwars: { width: 870, height: 623 },
  uhc: { width: 773, height: 414 },
  speeduhc: { width: 812, height: 414 },
  walls: { width: 633, height: 414 },
  vampirez: { width: 759, height: 324 },
  paintball: { width: 763, height: 605 },
  quake: { width: 736, height: 505 },
  turbokartracers: { width: 841, height: 414 },
  buildbattle: { width: 837, height: 540 },
  arenabrawl: { width: 779, height: 605 },
  pit: { width: 808, height: 414 },
  parkour: { width: 792, height: 641 },
  skywars: { width: 784, height: 505 },
  murdermystery: { width: 1103, height: 596 },
  copsandcrims: { width: 845, height: 505 },
  arcade: { width: 1064, height: 698 },
  tntgames: { width: 872, height: 414 },
  warlords: { width: 808, height: 749 },
  woolgames: { width: 891, height: 812 },
  megawalls: { width: 874, height: 509 },
  blitzsg: { width: 709, height: 513 },
  smashheroes: { width: 845, height: 328 },
  duels: { width: 1126, height: 687 },
  quests: { width: 722, height: 732 },
  challenges: { width: 971, height: 691 },
} satisfies Record<string, { width: number; height: number }>;

export type GameCard = keyof typeof GAME_CARD_SIZES;

// The bot has no all-time Quests card for an individual game.
export const isGameCard = (
  game: string,
  mode: string,
  period?: string,
): game is GameCard =>
  Object.hasOwn(GAME_CARD_SIZES, game) &&
  !(
    game === "quests" &&
    mode !== "overall" &&
    (period ?? "overall") === "overall"
  );

const MODE_CARD_SIZES: Partial<
  Record<GameCard, Record<string, { width: number; height: number }>>
> = {
  bedwars: { challenges: { width: 1033, height: 790 } },
};

export type CardChoice =
  | { card: "general" }
  | {
      card: GameCard;
      mode: string;
      submode?: string;
      period?: string;
      window?: { start: number; end: number };
    };

export const pageCard = (page: {
  game: { key: string };
  mode: string;
  submode: string | null;
  period?: string;
  window?: { start: number; end: number };
}): CardChoice =>
  isGameCard(page.game.key, page.mode, page.period)
    ? {
        card: page.game.key,
        mode: page.mode,
        ...(page.submode !== null && { submode: page.submode }),
        ...(page.period !== undefined && { period: page.period }),
        ...(page.window && { window: page.window }),
      }
    : { card: "general" };

// The route advertises these dimensions in its Open Graph metadata.
export const imageSize = (choice: CardChoice, variant: ImageVariant) =>
  variant === "og" && choice.card !== "general"
    ? (MODE_CARD_SIZES[choice.card]?.[choice.mode] ??
      GAME_CARD_SIZES[choice.card])
    : IMAGE_VARIANTS[variant];

export type RenderRequest = CardChoice & {
  variant: ImageVariant;
  player: Record<string, unknown>;
  guild: Record<string, unknown> | null;
  updatedAt: number;
  skin: Uint8Array;
};
