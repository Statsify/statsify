/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { BankTier } from "./profiles.ts";
import type { MemberView } from "./sections/index.ts";
import type { PlayerSkyBlock } from "@statsify/schemas";

export const toRecord = <K extends string, V>(
  keys: readonly K[],
  getValue: (key: K) => V
): Record<K, V> => Object.fromEntries(keys.map((key) => [key, getValue(key)])) as Record<K, V>;

export const SLAYER_BOSSES = ["zombie", "spider", "wolf", "enderman", "blaze", "vampire"] as const;

export type SlayerBoss = (typeof SLAYER_BOSSES)[number];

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

export const isRarity = (value: string): value is Rarity =>
  (RARITIES as readonly string[]).includes(value);

export type GameMode = "normal" | "ironman" | "stranded" | "bingo";

export interface PlayerRef {
  uuid: string;
  displayName: string;
}

export const MUSEUM_MILESTONES = 40;

export interface ProfileSummary {
  id: string;
  cuteName: string;
  gameMode: GameMode;
  selected: boolean;
  level: number;
  levelColor: string;
  nextLevelColor: string;
  xp: number;
  newProfile: boolean;
  purse: number;
  bank?: number;
  personalBank?: number;
  fairySouls: number;
}

export interface ProfileDetails {
  coopMembers: number;
  bankTier: BankTier;
  bankLimit: number;
  personalBankLimit?: number;
  firstJoin?: number;
  maxFairySouls?: number;
}

// The member holds only the sections the request asked for.
export interface SkyBlockProfileView<Member = Partial<MemberView>>
  extends PlayerRef, ProfileSummary, ProfileDetails {
  profiles: ProfileSummary[];
  member: Member;
  player: PlayerSkyBlock;
}

export type Slots = (ItemView | null)[];

export interface Level {
  level: number;
  maxLevel: number;
  xp: number;
  // At the max level, this is all the XP past it.
  xpCurrent: number;
  xpForNext?: number;
  progress: number;
}

// The API calls the basic tier "none".
export const KUUDRA_TIERS = ["none", "hot", "burning", "fiery", "infernal"] as const;

export type KuudraTier = (typeof KUUDRA_TIERS)[number];

export const PLAYER_STATS = [
  { id: "health", color: "§c" },
  { id: "defense", color: "§a" },
  { id: "true_defense", color: "§f" },
  { id: "strength", color: "§c" },
  { id: "crit_damage", color: "§9" },
  { id: "crit_chance", color: "§9" },
  { id: "attack_speed", color: "§e" },
  { id: "intelligence", color: "§b" },
  { id: "ferocity", color: "§c" },
  { id: "ability_damage", color: "§c" },
  { id: "speed", color: "§f" },
  { id: "combat_wisdom", color: "§3" },
] as const;

export type PlayerStat = (typeof PLAYER_STATS)[number]["id"];

export type Stats = Partial<Record<PlayerStat, number>>;

export const PET_SKIN_PREFIX = "PET_SKIN_";

export type PriceEntry =
  | { coins: number; source: "bin"; lowest: number; listings: number }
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

export type TierUnit = "level" | "milestone" | "charges" | "perfectGems" | "runicKills";

export interface ItemView {
  id: string;
  name: string;
  rarity?: Rarity;
  texture: ItemTexture;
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
  museum: Record<string, { category: string; xp: number; upgrade?: string }>;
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
      soulbound?: boolean;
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
