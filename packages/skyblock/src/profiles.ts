/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { toSkyBlockLevel } from "#leveling";
import type { APIData } from "@statsify/util";
import type { GameMode, ProfileSummary } from "#types";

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

const getGameMode = ({ game_mode }: APIData): GameMode => GAME_MODES[game_mode] ?? "normal";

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
    levelColor: LEVEL_COLORS.findLast(({ req }) => level >= req)!.color,
    xp,
    newProfile: isNewProfile(member),
    purse: member.currencies?.coin_purse ?? 0,
    bank: profile.banking?.balance,
    personalBank: member.profile?.bank_account,
  };
}
