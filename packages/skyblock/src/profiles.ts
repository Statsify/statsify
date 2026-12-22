/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { LEVELING } from "#data";
import { toSkyBlockLevel } from "#leveling";
import { minecraftColors, type APIData } from "@statsify/util";
import type { GameMode, ProfileSummary } from "#types";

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
    levelColor: (LEVEL_COLORS.findLast(({ from }) => level >= from) ?? LEVEL_COLORS[0]).code,
    xp,
    newProfile: isNewProfile(member),
    purse: member.currencies?.coin_purse ?? 0,
    bank: profile.banking?.balance,
    personalBank: member.profile?.bank_account,
  };
}
