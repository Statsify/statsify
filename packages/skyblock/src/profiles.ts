/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { toSkyBlockLevel } from "#leveling";
import {
  BANK_TIERS,
  type BankTier,
  type Freshness,
  type GameMode,
  PLAYER_CLAIMS,
  type PlayerExtras,
  type PlayerRef,
  type ProfileSummary,
  type Skill,
  type SkyBlockProfilesView,
  type StoredPlayerSkyBlock,
} from "#types";
import { minecraftColors, type APIData } from "@statsify/util";

const GAME_MODES: Record<string, GameMode> = {
  normal: "normal",
  ironman: "ironman",
  island: "stranded",
  bingo: "bingo",
};

const LEVEL_COLORS = Object.entries(LEVELING.sblevel_colours).map(([from, id]) => ({
  from: Number(from),
  code: minecraftColors.find((color) => color.id === id)!.code,
}));

export const getGameMode = ({ game_mode }: APIData): GameMode => GAME_MODES[game_mode] ?? "normal";

export const hasMarket = (profile: APIData) => getGameMode(profile) === "normal";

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
  Object.entries<APIData>(profile.members).filter(([, member]) => !isPending(member));

// A member who left keeps a deletion_notice.
export function isMember(profile: APIData, uuid: string) {
  const member = profile.members[uuid];
  if (!member) return false;
  return member.profile?.deletion_notice === undefined && !isPending(member);
}

// A co-op member's personal bank holds a fifth of the co-op bank's limit.
const BANK_LIMITS: Record<BankTier, number> = {
  STARTER: 50e6,
  GOLD: 100e6,
  DELUXE: 250e6,
  SUPER_DELUXE: 500e6,
  PREMIER: 1e9,
  LUXURIOUS: 6e9,
  PALATIAL: 60e9,
};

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
  const gameMode = getGameMode(profile);
  const bankTier = getBankTier(profile);
  const bankLimit = BANK_LIMITS[bankTier];
  const personalBank = member.profile?.bank_account;

  return {
    id: profile.profile_id,
    cuteName: profile.cute_name,
    gameMode,
    selected: profile.selected ?? false,
    members: Object.entries<APIData>(profile.members).map(([id, other]) => ({
      uuid: id,
      removed: other.profile?.deletion_notice !== undefined,
      invited: isPending(other),
    })),
    level,
    levelColor: (LEVEL_COLORS.findLast(({ from }) => level >= from) ?? LEVEL_COLORS[0]).code,
    xp,
    newProfile: isNewProfile(member),
    purse: member.currencies?.coin_purse ?? 0,
    bank: profile.banking?.balance,
    bankTier,
    bankLimit,
    personalBank,
    personalBankLimit: personalBank === undefined ? undefined : bankLimit / 5,
    firstJoin: member.profile?.first_join,
    fairySouls: member.fairy_soul?.total_collected ?? 0,
    // Stranded and Bingo islands hold fewer souls, and nothing says how many.
    maxFairySouls:
      gameMode === "normal" || gameMode === "ironman" ? LEVELING.fairy_souls : undefined,
  };
}

// Carpentry has no achievement.
const SKILL_ACHIEVEMENTS = {
  farming: "harvester",
  mining: "excavator",
  combat: "combat",
  foraging: "gatherer",
  fishing: "angler",
  enchanting: "augmentation",
  alchemy: "concoctor",
  taming: "domesticator",
  hunting: "predator",
} as const satisfies Partial<Record<Skill, keyof StoredPlayerSkyBlock>>;

export function toPlayerExtras(stored: StoredPlayerSkyBlock): PlayerExtras {
  const highestSkills: PlayerExtras["highestSkills"] = {};
  for (const [skill, key] of Object.entries(SKILL_ACHIEVEMENTS)) {
    const level = stored[key];
    if (level) highestSkills[skill as Skill] = level;
  }

  const claimed: PlayerExtras["claimed"] = {};
  for (const claim of PLAYER_CLAIMS) {
    const at = stored[claim];
    if (at) claimed[claim] = at;
  }

  return {
    highestSkills,
    commissions: stored.hardWorkingMiner ?? 0,
    claimed,
  };
}

export function toProfilesView(
  player: PlayerRef,
  profiles: APIData[],
  freshness: Freshness
): SkyBlockProfilesView {
  return {
    ...player,
    ...freshness,
    profiles: profiles
      .filter((profile) => isMember(profile, player.uuid))
      .map((profile) => toProfileSummary(profile, player.uuid)),
  };
}

function selectProfile<T extends Pick<ProfileSummary, "id" | "cuteName" | "selected" | "xp">>(
  profiles: T[],
  segment?: string
): T | undefined {
  if (segment !== undefined) {
    const name = segment.toLowerCase();
    return profiles.find(
      ({ id, cuteName }) => id.toLowerCase() === name || cuteName.toLowerCase() === name
    );
  }

  let highest: T | undefined;
  for (const profile of profiles) {
    if (profile.selected) return profile;
    if (!highest || profile.xp > highest.xp) highest = profile;
  }

  return highest;
}

export function findProfile(
  profiles: APIData[],
  uuid: string,
  profile?: string
): APIData | undefined {
  const own = profiles
    .filter((candidate) => isMember(candidate, uuid))
    .map((raw) => ({
      raw,
      id: raw.profile_id,
      cuteName: raw.cute_name,
      selected: raw.selected ?? false,
      xp: raw.members[uuid].leveling?.experience ?? 0,
    }));
  return selectProfile(own, profile)?.raw;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("selectProfile", () => {
    it("should match either name and prefer the selected profile over XP", () => {
      const first = { id: "aB", cuteName: "Kiwi", xp: 10, selected: false };
      const second = { id: "cd", cuteName: "Pear", xp: 0, selected: true };
      expect(selectProfile([first, second], "Ab")).toBe(first);
      expect(selectProfile([first, second], "PEAR")).toBe(second);
      expect(selectProfile([first, second], "")).toBeUndefined();
      expect(selectProfile([first, second])).toBe(second);
      expect(selectProfile([first, { ...second, selected: false }])).toBe(first);
      expect(selectProfile([])).toBeUndefined();
    });
  });
}
