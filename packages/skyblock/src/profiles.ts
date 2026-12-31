/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { toSkyBlockLevel } from "#leveling";
import type { APIData } from "@statsify/util";
import type { GameMode, ProfileDetails, ProfileSummary } from "#types";

const GAME_MODES: Record<string, GameMode> = {
  normal: "normal",
  ironman: "ironman",
  island: "stranded",
  bingo: "bingo",
};

const LEVEL_COLORS = [
  { req: 0, color: "§7" },
  { req: 40, color: "§f" },
  { req: 80, color: "§e" },
  { req: 120, color: "§a" },
  { req: 160, color: "§2" },
  { req: 200, color: "§b" },
  { req: 240, color: "§3" },
  { req: 280, color: "§9" },
  { req: 320, color: "§d" },
  { req: 360, color: "§5" },
  { req: 400, color: "§6" },
  { req: 440, color: "§c" },
  { req: 480, color: "§4" },
];

const getLevelColor = (level: number) => LEVEL_COLORS.findLast(({ req }) => level >= req)!.color;

const getGameMode = ({ game_mode }: APIData): GameMode => GAME_MODES[game_mode] ?? "normal";

export const hasMarket = (profile: APIData) => getGameMode(profile) === "normal";

export function hasMuseum(profile: APIData) {
  const gameMode = getGameMode(profile);
  return gameMode !== "bingo" && gameMode !== "stranded";
}

const GAME_MODE_BADGES: Record<GameMode, string> = {
  normal: "",
  ironman: "§7♲",
  stranded: "§a☀",
  bingo: "§6Ⓑ",
};

const FORMATTED_PROFILES: Record<string, string | undefined> = {
  Apple: "§cApple",
  Banana: "§eBanana",
  Blueberry: "§9Blueberry",
  Coconut: "§6Coco§fnut",
  Cucumber: "§2Cucumber",
  Grapes: "§5Grapes",
  Kiwi: "§aKiwi",
  Lemon: "§eLemon",
  Lime: "§aLime",
  Mango: "§6Mango",
  Orange: "§6Orange",
  Papaya: "§6Papaya",
  Peach: "§dPeach",
  Pear: "§aPear",
  Pineapple: "§ePineapple",
  Pomegranate: "§4Pomegranate",
  Raspberry: "§dRaspberry",
  Strawberry: "§cStrawberry",
  Tomato: "§cTomato",
  Watermelon: "§aWater§cmelon",
  Zucchini: "§2Zucchini",
};

export function formatProfileName({
  cuteName,
  gameMode,
}: Pick<ProfileSummary, "cuteName" | "gameMode">) {
  const badge = GAME_MODE_BADGES[gameMode];
  return `${FORMATTED_PROFILES[cuteName] ?? cuteName}${badge && ` ${badge}`}`;
}

function isNewProfile(member: APIData) {
  const hasSkillXp = Object.entries<number>(member.player_data?.experience ?? {}).some(
    ([key, xp]) => /^SKILL_[A-Z]+$/.test(key) && xp > 0
  );
  // With the inventory API off, inventory can still hold the sacks bag.
  const inventoryOff =
    member.inventory !== undefined && member.inventory.inv_contents === undefined;

  // Profiles from before SkyBlock levels have no leveling at all.
  return (
    member.leveling !== undefined &&
    (member.leveling.experience ?? 0) === 0 &&
    !hasSkillXp &&
    !inventoryOff
  );
}

const isPending = (member: APIData) => member.profile?.coop_invitation?.confirmed === false;

// Co-op sums still count members who left.
export const getCoopMembers = (profile: APIData) =>
  Object.values<APIData>(profile.members).filter((member) => !isPending(member));

// A member who left keeps a deletion_notice.
function isMember(profile: APIData, uuid: string) {
  const member = profile.members[uuid];
  if (!member) return false;
  return member.profile?.deletion_notice === undefined && !isPending(member);
}

const BANK_LIMITS = {
  STARTER: 50_000_000,
  GOLD: 100_000_000,
  DELUXE: 250_000_000,
  SUPER_DELUXE: 500_000_000,
  PREMIER: 1_000_000_000,
  LUXURIOUS: 6_000_000_000,
  PALATIAL: 60_000_000_000,
};

const PERSONAL_BANK_SHARE = 5;

export type BankTier = keyof typeof BANK_LIMITS;

const BANK_TIERS = Object.keys(BANK_LIMITS) as BankTier[];

// The members' completed tasks can disagree on the bank tier.
function getBankTier(profile: APIData): BankTier {
  const tasks = new Set<string>();

  for (const member of Object.values<APIData>(profile.members)) {
    for (const task of member.leveling?.completed_tasks ?? []) tasks.add(task);
  }

  return BANK_TIERS.findLast((tier) => tasks.has(`BANK_UPGRADE_${tier}`)) ?? "STARTER";
}

export function toProfileSummary(profile: APIData, uuid: string): ProfileSummary {
  const member = profile.members[uuid];
  const xp = member.leveling?.experience ?? 0;
  const { level } = toSkyBlockLevel(xp);

  return {
    id: profile.profile_id,
    cuteName: profile.cute_name,
    gameMode: getGameMode(profile),
    selected: profile.selected ?? false,
    level,
    levelColor: getLevelColor(level),
    nextLevelColor: getLevelColor(level + 1),
    xp,
    newProfile: isNewProfile(member),
    purse: member.currencies?.coin_purse ?? 0,
    bank: profile.banking?.balance,
    personalBank: member.profile?.bank_account,
    fairySouls: member.fairy_soul?.total_collected ?? 0,
  };
}

export function getProfileDetails(profile: APIData, uuid: string): ProfileDetails {
  const member = profile.members[uuid];
  const gameMode = getGameMode(profile);
  const bankTier = getBankTier(profile);
  const bankLimit = BANK_LIMITS[bankTier];

  return {
    coopMembers: Object.keys(profile.members).filter((id) => isMember(profile, id)).length,
    bankTier,
    bankLimit,
    personalBankLimit:
      member.profile?.bank_account === undefined ? undefined : bankLimit / PERSONAL_BANK_SHARE,
    firstJoin: member.profile?.first_join,
    maxFairySouls:
      gameMode === "normal" || gameMode === "ironman" ? LEVELING.fairySouls : undefined,
  };
}

export const getProfileSummaries = (profiles: APIData[], uuid: string) =>
  profiles
    .filter((profile) => isMember(profile, uuid))
    .map((profile) => toProfileSummary(profile, uuid));

export function selectProfile(profiles: ProfileSummary[], segment?: string) {
  if (segment !== undefined) {
    const name = segment.toLowerCase();
    return profiles.find(
      ({ id, cuteName }) => id.toLowerCase() === name || cuteName.toLowerCase() === name
    );
  }

  let highest: ProfileSummary | undefined;

  for (const profile of profiles) {
    if (profile.selected) return profile;
    if (!highest || profile.xp > highest.xp) highest = profile;
  }

  return highest;
}
