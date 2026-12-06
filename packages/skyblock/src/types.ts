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

export const REPUTATION_RANKS = ["neutral", "friendly", "trusted", "honored", "hero"] as const;

export type ReputationRank = (typeof REPUTATION_RANKS)[number];

export const JACOB_MEDALS = ["gold", "silver", "bronze"] as const;

export type JacobMedal = (typeof JACOB_MEDALS)[number];

export const TROPHY_TIERS = ["bronze", "silver", "gold", "diamond"] as const;

export type TrophyTier = (typeof TROPHY_TIERS)[number];

export const TROPHY_HUNTER_RANKS = ["novice", "adept", "expert", "master"] as const;

export type TrophyHunterRank = (typeof TROPHY_HUNTER_RANKS)[number];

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

export const COLLECTION_CATEGORIES = [
  "FARMING",
  "MINING",
  "COMBAT",
  "FORAGING",
  "FISHING",
  "RIFT",
] as const;

export type CollectionCategory = (typeof COLLECTION_CATEGORIES)[number];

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

// The stored player's PlayerSkyBlock, where Mongo leaves out a 0.
export interface StoredPlayerSkyBlock {
  angler?: number;
  augmentation?: number;
  combat?: number;
  concoctor?: number;
  domesticator?: number;
  excavator?: number;
  gatherer?: number;
  harvester?: number;
  predator?: number;
  hardWorkingMiner?: number;
  centuryCake?: number;
  centuryCake200?: number;
  potatoTalisman?: number;
  freeCookie?: number;
}

export const PLAYER_CLAIMS = [
  "centuryCake",
  "centuryCake200",
  "potatoTalisman",
  "freeCookie",
] as const;

type PlayerClaim = (typeof PLAYER_CLAIMS)[number];

export interface PlayerExtras {
  highestSkills: Partial<Record<Skill, number>>;
  // Commissions count over every profile.
  commissions: number;
  // Each claim maps to when it was claimed.
  claimed: Partial<Record<PlayerClaim, number>>;
}

export interface SkyBlockProfilesView extends PlayerRef, Freshness {
  profiles: ProfileSummary[];
}

export const BANK_TIERS = [
  "STARTER",
  "GOLD",
  "DELUXE",
  "SUPER_DELUXE",
  "PREMIER",
  "LUXURIOUS",
  "PALATIAL",
] as const;

export type BankTier = (typeof BANK_TIERS)[number];

export const MUSEUM_MILESTONES = 25;

export interface ProfileSummary {
  id: string;
  cuteName: string;
  gameMode: GameMode;
  selected: boolean;
  members: { uuid: string; removed: boolean; invited: boolean }[];
  level: number;
  levelColor: string;
  xp: number;
  newProfile: boolean;
  purse: number;
  bank?: number;
  bankTier: BankTier;
  bankLimit: number;
  personalBank?: number;
  personalBankLimit?: number;
  firstJoin?: number;
  fairySouls: number;
  maxFairySouls?: number;
}

export interface SkyBlockProfileView extends PlayerRef, Freshness, ProfileSummary {
  member: MemberView;
  player?: PlayerExtras;
  gardenFetchedAt?: number;
  marketDown?: Exclude<keyof MemberView, "apiSettings">[];
}

export type Slots = (ItemView | null)[];

export const INVENTORIES = [
  "inventory",
  "enderChest",
  "backpacks",
  "personalVault",
  "accessoryBag",
  "potionBag",
  "fishingBag",
  "quiver",
  "sacksBag",
  "farmingToolkit",
  "huntingToolkit",
  "riftInventory",
  "riftEnderChest",
] as const;

export type InventoryId = (typeof INVENTORIES)[number];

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

export type TreeLayout = Record<
  string,
  {
    x: number;
    y: number;
    maxLevel: number;
    stats?: { id: PlayerStat; base: number; perLevel: number }[];
  }
>;

// The API calls the basic tier "none".
export const KUUDRA_TIERS = ["none", "hot", "burning", "fiery", "infernal"] as const;

const STAT_GROUPS = [
  "combat",
  "mining",
  "farming",
  "foraging",
  "fishing",
  "misc",
  "wisdoms",
] as const;

export type StatGroup = (typeof STAT_GROUPS)[number];

export const PLAYER_STATS = [
  { id: "health", symbol: "❤", color: "§c", group: "combat" },
  { id: "defense", symbol: "❈", color: "§a", group: "combat" },
  { id: "true_defense", symbol: "❂", color: "§f", group: "combat" },
  { id: "strength", symbol: "❁", color: "§c", group: "combat" },
  {
    id: "crit_damage",
    symbol: "☠",
    color: "§9",
    group: "combat",
    percent: true,
  },
  {
    id: "crit_chance",
    symbol: "☣",
    color: "§9",
    group: "combat",
    percent: true,
  },
  {
    id: "attack_speed",
    symbol: "⚔",
    color: "§e",
    group: "combat",
    percent: true,
    aliases: ["Bonus Attack Speed"],
  },
  { id: "swing_range", symbol: "Ⓢ", color: "§e", group: "combat" },
  { id: "intelligence", symbol: "✎", color: "§b", group: "combat" },
  { id: "ferocity", symbol: "⫽", color: "§c", group: "combat" },
  {
    id: "ability_damage",
    symbol: "๑",
    color: "§c",
    group: "combat",
    percent: true,
  },
  { id: "health_regen", symbol: "❣", color: "§c", group: "combat" },
  { id: "vitality", symbol: "♨", color: "§4", group: "combat" },
  { id: "mending", symbol: "☄", color: "§a", group: "combat" },
  { id: "breaking_power", symbol: "Ⓟ", color: "§2", group: "mining" },
  { id: "mining_speed", symbol: "⸕", color: "§6", group: "mining" },
  { id: "mining_spread", symbol: "▚", color: "§e", group: "mining" },
  { id: "gemstone_spread", symbol: "▚", color: "§e", group: "mining" },
  { id: "pristine", symbol: "✧", color: "§5", group: "mining" },
  { id: "mining_fortune", symbol: "☘", color: "§6", group: "mining" },
  { id: "ore_fortune", symbol: "☘", color: "§6", group: "mining" },
  { id: "block_fortune", symbol: "☘", color: "§6", group: "mining" },
  { id: "dwarven_metal_fortune", symbol: "☘", color: "§6", group: "mining" },
  { id: "gemstone_fortune", symbol: "☘", color: "§6", group: "mining" },
  { id: "heat_resistance", symbol: "♨", color: "§c", group: "mining" },
  { id: "cold_resistance", symbol: "❄", color: "§b", group: "mining" },
  { id: "farming_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "wheat_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "carrot_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "potato_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "pumpkin_fortune", symbol: "☘", color: "§6", group: "farming" },
  {
    id: "melon_slice_fortune",
    symbol: "☘",
    color: "§6",
    group: "farming",
    aliases: ["Melon Fortune"],
  },
  { id: "mushroom_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "cactus_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "sugar_cane_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "nether_wart_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "cocoa_beans_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "sunflower_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "moonflower_fortune", symbol: "☘", color: "§6", group: "farming" },
  { id: "wild_rose_fortune", symbol: "☘", color: "§6", group: "farming" },
  {
    id: "bonus_pest_chance",
    symbol: "ൠ",
    color: "§2",
    group: "farming",
    percent: true,
  },
  { id: "overbloom", symbol: "☀", color: "§e", group: "farming" },
  { id: "sweep", symbol: "∮", color: "§2", group: "foraging" },
  { id: "foraging_fortune", symbol: "☘", color: "§6", group: "foraging" },
  { id: "fig_fortune", symbol: "☘", color: "§6", group: "foraging" },
  { id: "mangrove_fortune", symbol: "☘", color: "§6", group: "foraging" },
  { id: "helix_fortune", symbol: "☘", color: "§6", group: "foraging" },
  {
    id: "timber",
    symbol: "",
    color: "§4",
    group: "foraging",
    percent: true,
  },
  {
    id: "sea_creature_chance",
    symbol: "α",
    color: "§3",
    group: "fishing",
    percent: true,
  },
  { id: "fishing_speed", symbol: "☂", color: "§b", group: "fishing" },
  {
    id: "double_hook_chance",
    symbol: "⚓",
    color: "§9",
    group: "fishing",
    percent: true,
  },
  {
    id: "treasure_chance",
    symbol: "⛃",
    color: "§6",
    group: "fishing",
    percent: true,
  },
  {
    id: "trophy_chance",
    symbol: "♔",
    color: "§6",
    group: "fishing",
    percent: true,
    aliases: ["Trophy Fish Chance"],
  },
  { id: "speed", symbol: "✦", color: "§f", group: "misc" },
  { id: "magic_find", symbol: "✯", color: "§b", group: "misc" },
  { id: "pet_luck", symbol: "♣", color: "§d", group: "misc" },
  { id: "tracking", symbol: "❃", color: "§d", group: "misc" },
  { id: "respiration", symbol: "⚶", color: "§3", group: "misc" },
  { id: "pressure_resistance", symbol: "❍", color: "§9", group: "misc" },
  { id: "fear", symbol: "", color: "§5", group: "misc" },
  {
    id: "hunting_fortune",
    symbol: "",
    color: "§d",
    group: "misc",
    aliases: ["Hunter Fortune"],
  },
  { id: "pull", symbol: "", color: "§b", group: "misc" },
  { id: "charm_chance", symbol: "", color: "§d", group: "misc" },
  { id: "combat_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "mining_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "farming_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "foraging_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "fishing_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "enchanting_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "alchemy_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "carpentry_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "runecrafting_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "social_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "taming_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
  { id: "hunting_wisdom", symbol: "☯", color: "§3", group: "wisdoms" },
] as const;

export type PlayerStat = (typeof PLAYER_STATS)[number]["id"];

export type Stats = Partial<Record<PlayerStat, number>>;

export interface StatValue {
  stat: PlayerStat;
  value: number;
}

export const PET_SKIN_PREFIX = "PET_SKIN_";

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

export type TierUnit = "level" | "milestone" | "charges" | "perfectGems" | "runicKills";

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
  recombobulated: boolean;
  // An accessory's enrichment is its stat id.
  enrichment?: string;
  perfectGems?: number;
  // Counters are keyed by API key, like runic_kills.
  counters?: Record<string, number>;
}

// model is the item_model a modern client draws in the item's place.
export type ItemTexture = {
  model?: string;
  // customData holds the ExtraAttributes that pick its look.
  customData?: Record<string, number>;
} & ({ kind: "item"; id: number; damage: number; color?: number } | { kind: "head"; skin: string });

export type ItemRequirement =
  | { type: "SLAYER"; boss: SlayerBoss; level: number }
  | { type: "HEART_OF_THE_MOUNTAIN"; tier: number };

export interface ItemsResource {
  // An item or armor set → its museum entry.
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
      model?: string;
      category?: string;
      requirements?: ItemRequirement[];
      riftOnly?: boolean;
      npcPrice?: number;
      // Each of a minion's tiers carries the minion's type.
      generator?: string;
      generatorTier?: number;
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
