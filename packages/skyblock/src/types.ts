/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Faction } from "./sections/crimson.ts";
import type { JacobBracket, JacobMedal } from "./sections/jacob.ts";
import type { TrophyTier } from "./sections/fishing.ts";
import type { Whisper } from "./sections/hotf.ts";
import type { MemberView } from "./sections/index.ts";
import type { SlayerBoss } from "./sections/slayers.ts";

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
}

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

export interface HotfSection {
  level: Level;
  centerLevel: number;
  loadout: { selected: number; total: number };
  tokens: { spent: number };
  ability?: string;
  // Spent counts the selected loadout's only.
  whispers: Record<Whisper, { total: number; spent: number }>;
  nodes: TreeNode[];
}

export interface CrimsonSection {
  faction?: Faction;
  reputation: Record<Faction, number>;
  kuudra: KuudraTier[];
  dojo: { test: string; points: number }[];
  dojoPoints: number;
  minibosses: { boss: string; kills: number }[];
}

// The API calls the basic tier "none".
export const KUUDRA_TIERS = ["none", "hot", "burning", "fiery", "infernal"] as const;

interface KuudraTier {
  tier: string;
  completions: number;
  // The texture is the tier's key.
  texture: ItemTexture;
}

export interface FishingSection {
  trophyFish: TrophyFish[];
  trophyFishCaught: number;
  itemsFished: Record<"total" | "normal" | "treasure" | "largeTreasure" | "outstanding", number>;
  seaCreatureKills: number;
  // Sea creatures sort by the most kills first.
  seaCreatures: { name: string; kills: number }[];
}

export interface TrophyFish {
  id: string;
  name: string;
  tiers: Record<TrophyTier, number>;
}

export interface JacobSection {
  // Medals count only the unspent ones.
  medals: Record<JacobMedal, number>;
  contests: number;
  crops: JacobCrop[];
  // These perks are the ones bought from Anita.
  perks: { farmingFortune: number; farmingLevelCap: number };
}

interface JacobCrop {
  // The id is the API's item id, like INK_SACK:3.
  id: string;
  name: string;
  texture?: ItemTexture;
  // The bracket is the best one reached.
  bracket?: JacobBracket;
  personalBest?: number;
}

export interface ChocolateSection {
  // The level goes up by one for each prestige.
  level: number;
  chocolate: number;
  // The total counts all-time chocolate.
  total: number;
  sincePrestige: number;
  // Prestige VI is the last, so it has no next prestige.
  nextPrestige?: number;
  rabbits: { rarity: Rarity; found: number; total: number }[];
  employees: { employee: string; level: number }[];
  timeTower: number;
}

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
}
