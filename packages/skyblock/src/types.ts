/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { MemberView } from "./sections/index.ts";

export const SKILLS = [
  "farming",
  "mining",
  "combat",
  "foraging",
  "fishing",
  "enchanting",
  "alchemy",
  "taming",
  "carpentry",
  "hunting",
  "runecrafting",
  "social",
] as const;

export type Skill = (typeof SKILLS)[number];

export const DUNGEON_CLASSES = ["healer", "mage", "berserk", "archer", "tank"] as const;

export type DungeonClass = (typeof DUNGEON_CLASSES)[number];

export const SLAYER_BOSSES = ["zombie", "spider", "wolf", "enderman", "blaze", "vampire"] as const;

export type SlayerBoss = (typeof SLAYER_BOSSES)[number];

export const POWDERS = ["mithril", "gemstone", "glacite"] as const;

export type Powder = (typeof POWDERS)[number];

export const WHISPERS = ["forest", "desert"] as const;

export type Whisper = (typeof WHISPERS)[number];

export const JACOB_MEDALS = ["gold", "silver", "bronze"] as const;

export type JacobMedal = (typeof JACOB_MEDALS)[number];

export const TROPHY_TIERS = ["bronze", "silver", "gold", "diamond"] as const;

export type TrophyTier = (typeof TROPHY_TIERS)[number];

const CATCHES = ["normal", "treasure", "largeTreasure", "outstanding"] as const;

export type Catch = (typeof CATCHES)[number];

export const AUCTION_KEYS = {
  created: "created",
  completed: "completed",
  won: "won",
  bids: "bids",
  highestBid: "highest_bid",
  goldSpent: "gold_spent",
  goldEarned: "gold_earned",
  fees: "fees",
} as const;

export type AuctionStat = keyof typeof AUCTION_KEYS;

export const AUCTION_STATS = Object.keys(AUCTION_KEYS) as AuctionStat[];

export const RARITIES = [
  "COMMON",
  "UNCOMMON",
  "RARE",
  "EPIC",
  "LEGENDARY",
  "MYTHIC",
  "DIVINE",
  "SPECIAL",
  "VERY_SPECIAL",
  "ULTIMATE",
  "ADMIN",
] as const;

export type Rarity = (typeof RARITIES)[number];
export type GameMode = "normal" | "ironman" | "stranded" | "bingo";

export interface Freshness {
  fetchedAt: number;
  stale: boolean;
}

export interface PlayerRef {
  uuid: string;
  displayName: string;
}

export interface SkyBlockProfilesView extends PlayerRef, Freshness {
  profiles: ProfileSummary[];
}

export interface ProfileSummary {
  id: string;
  cuteName: string;
  gameMode: GameMode;
  selected: boolean;
  level: number;
  levelColor: string;
  xp: number;
  newProfile: boolean;
  purse: number;
  bank?: number;
  personalBank?: number;
  fairySouls: number;
}

export interface SkyBlockProfileView extends PlayerRef, Freshness, ProfileSummary {
  member: MemberView;
  gardenFetchedAt?: number;
  marketDown?: Exclude<keyof MemberView, "apiSettings">[];
}

export type Slots = (ItemView | null)[];

export interface ApiSettings {
  skills: boolean;
  inventory: boolean;
  personalVault: boolean;
  collections: boolean;
  banking: boolean;
  museum?: boolean;
}

export interface Level {
  level: number;
  maxLevel: number;
  xp: number;
  // At the max level, this is all the XP past it.
  xpCurrent: number;
  xpForNext?: number;
  progress: number;
}

export type DungeonGrade = "S+" | "S" | "A" | "B" | "C" | "D";

export interface TreeNode {
  id: string;
  level: number;
  maxLevel: number;
  x: number;
  y: number;
  enabled: boolean;
}

export type TreeLayout = Record<string, { x: number; y: number; maxLevel: number }>;

// The API calls the basic tier "none".
export const KUUDRA_TIERS = ["none", "hot", "burning", "fiery", "infernal"] as const;

// Prices are per unit.
export type PriceEntry =
  | { coins: number; source: "bin"; listings: number }
  | { coins: number; source: "bazaar"; buy: number }
  | { coins: number; source: "npc" };

export interface PriceMap {
  asOf: number;
  entries: Record<string, PriceEntry>;
}

interface BazaarProduct {
  instantBuy?: number;
  instantSell?: number;
  buyPrice: number;
  sellPrice: number;
  buyMovingWeek: number;
  sellMovingWeek: number;
}

export type Bazaar = Record<string, BazaarProduct>;

export interface ItemCost {
  coins: number;
}

export interface PowerStat {
  name: string;
  color: string;
  value: number;
}

export interface ItemView {
  id: string;
  name: string;
  // Lore keeps its § codes, normalized as 1.8 draws them.
  lore: string[];
  rarity?: Rarity;
  texture: ItemTexture;
  reforge?: string;
  // An accessory's enrichment is its stat id.
  enrichment?: string;
}

export type ItemTexture =
  | { kind: "item"; id: number; damage: number; color?: number }
  | { kind: "head"; skin: string };

export type ItemRequirement =
  | { type: "SLAYER"; boss: SlayerBoss; level: number }
  | { type: "HEART_OF_THE_MOUNTAIN"; tier: number };

export interface ItemsResource {
  museum: Record<string, string>;
  items: Record<
    string,
    {
      name: string;
      tier?: Rarity;
      material: string;
      durability?: number;
      skin?: string;
      color?: string;
      category?: string;
      requirements?: ItemRequirement[];
      riftOnly?: boolean;
      npcPrice?: number;
    }
  >;
}

export interface PriceView {
  id: string;
  name: string;
  rarity?: Rarity;
  texture?: ItemTexture;
  bazaar?: BazaarProduct;
  lowestBin?: { coins: number; listings: number };
  npc?: number;
  asOf: number;
}

export interface ItemMatch {
  id: string;
  name: string;
  rarity?: Rarity;
}
