/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FormattedGame } from "@statsify/schemas";
import {
  SkyBlockAccessoriesProfile,
  getInactiveIcons,
  getMissingIcons,
} from "./accessories.profile.js";
import { SkyBlockStatsProfile } from "./stats.profile.js";
import { SkyBlockChocolateProfile } from "./chocolate.profile.js";
import { SkyBlockCrimsonProfile, getCrimsonIcons } from "./crimson.profile.js";
import { SkyBlockDungeonsProfile, SkyBlockEssenceProfile } from "./dungeons.profile.js";
import { SkyBlockExperimentsProfile } from "./experiments.profile.js";
import { SkyBlockFishingProfile } from "./fishing.profile.js";
import { SkyBlockGearProfile, getGearIcons } from "./gear.profile.js";
import { SkyBlockGardenProfile, getGardenIcons } from "./garden.profile.js";
import { SkyBlockHotfProfile } from "./hotf.profile.js";
import { SkyBlockHotmProfile } from "./hotm.profile.js";
import { SkyBlockJacobProfile, getJacobIcons } from "./jacob.profile.js";
import { SkyBlockLevelProfile, getLevelIcons } from "./level.profile.js";
import { SkyBlockMiscProfile } from "./misc.profile.js";
import { SkyBlockMuseumProfile } from "./museum.profile.js";
import { SkyBlockNetworthProfile, getNetworthIcons } from "./networth.profile.js";
import { SkyBlockPetsProfile, getPetIcons } from "./pets.profile.js";
import { SkyBlockRiftProfile } from "./rift.profile.js";
import { SkyBlockSkillsProfile } from "./skills.profile.js";
import { SkyBlockSlayersProfile } from "./slayers.profile.js";
import { SkyBlockSummaryProfile } from "./summary.profile.js";
import { getBackground } from "@statsify/assets";
import type {
  GameMode,
  ItemTexture,
  MemberView,
  SkyBlockProfileView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { LocalizationString, LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const GAME_MODES: Record<GameMode, { emoji: string | false; badge: string }> = {
  normal: { emoji: false, badge: "" },
  ironman: { emoji: "♻️", badge: " §7♲" },
  stranded: { emoji: "🏝️", badge: " §a☀" },
  bingo: { emoji: "🎯", badge: " §6Ⓑ" },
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

export type SkyBlockProfile = (props: SkyBlockProfileProps) => JSX.Element;

export interface SkyBlockCard {
  title: (t: LocalizeFunction) => string;
  sections: SkyBlockSection[];
  icons?: (member: MemberView) => ItemTexture[];
  profile: SkyBlockProfile | SkyBlockSubPage[];
}

interface SkyBlockSubPage {
  label: LocalizationString;
  profile: SkyBlockProfile;
  icons?: SkyBlockCard["icons"];
}

export const SKYBLOCK_CARDS = {
  profile: {
    title: (t) => t("skyblock.titles.profile"),
    sections: ["skills", "dungeons", "slayers", "accessories", "networth"],
    profile: SkyBlockSummaryProfile,
  },
  networth: {
    title: (t) => t("skyblock.titles.networth"),
    sections: ["networth"],
    icons: getNetworthIcons,
    profile: SkyBlockNetworthProfile,
  },
  skills: {
    title: (t) => t("skyblock.titles.skills"),
    sections: ["skills"],
    profile: SkyBlockSkillsProfile,
  },
  pets: {
    title: (t) => t("skyblock.titles.pets"),
    sections: ["pets"],
    icons: getPetIcons,
    profile: SkyBlockPetsProfile,
  },
  hotm: {
    title: (t) => t("skyblock.titles.hotm"),
    sections: ["hotm"],
    profile: SkyBlockHotmProfile,
  },
  slayers: {
    title: (t) => t("skyblock.titles.slayers"),
    sections: ["slayers"],
    profile: SkyBlockSlayersProfile,
  },
  dungeons: {
    title: (t) => t("skyblock.titles.dungeons"),
    sections: ["dungeons"],
    profile: [
      {
        label: (t) => t("skyblock.catacombs"),
        profile: (props) => <SkyBlockDungeonsProfile {...props} mode="normal" />,
      },
      {
        label: (t) => t("skyblock.masterMode"),
        profile: (props) => <SkyBlockDungeonsProfile {...props} mode="master" />,
      },
      { label: (t) => t("skyblock.essence"), profile: SkyBlockEssenceProfile },
    ],
  },
  accessories: {
    title: (t) => t("skyblock.titles.accessories"),
    sections: ["accessories"],
    profile: [
      {
        label: (t) => t("skyblock.accessories"),
        profile: (props) => <SkyBlockAccessoriesProfile {...props} page="missing" />,
        icons: getMissingIcons,
      },
      {
        label: (t) => t("skyblock.inactive"),
        profile: (props) => <SkyBlockAccessoriesProfile {...props} page="inactive" />,
        icons: getInactiveIcons,
      },
    ],
  },
  level: {
    title: (t) => t("skyblock.titles.level"),
    sections: ["level"],
    icons: getLevelIcons,
    profile: SkyBlockLevelProfile,
  },
  crimson: {
    title: (t) => t("skyblock.titles.crimson"),
    sections: ["crimson"],
    icons: getCrimsonIcons,
    profile: SkyBlockCrimsonProfile,
  },
  fishing: {
    title: (t) => t("skyblock.titles.fishing"),
    sections: ["fishing"],
    profile: [
      {
        label: (t) => t("skyblock.trophyFish"),
        profile: (props) => <SkyBlockFishingProfile {...props} page="trophyFish" />,
      },
      {
        label: (t) => t("skyblock.seaCreatures"),
        profile: (props) => <SkyBlockFishingProfile {...props} page="seaCreatures" />,
      },
    ],
  },
  jacob: {
    title: (t) => t("skyblock.titles.jacob"),
    sections: ["jacob"],
    icons: getJacobIcons,
    profile: SkyBlockJacobProfile,
  },
  garden: {
    title: (t) => t("skyblock.titles.garden"),
    sections: ["garden"],
    icons: getGardenIcons,
    profile: SkyBlockGardenProfile,
  },
  chocolate: {
    title: (t) => t("skyblock.titles.chocolate"),
    sections: ["chocolate"],
    profile: SkyBlockChocolateProfile,
  },
  hotf: {
    title: (t) => t("skyblock.titles.hotf"),
    sections: ["hotf"],
    profile: SkyBlockHotfProfile,
  },
  stats: {
    title: (t) => t("skyblock.titles.stats"),
    sections: ["stats"],
    profile: [
      {
        label: (t) => t("skyblock.statPages.combat"),
        profile: (props) => <SkyBlockStatsProfile {...props} page="combat" />,
      },
      {
        label: (t) => t("skyblock.statPages.gathering"),
        profile: (props) => <SkyBlockStatsProfile {...props} page="gathering" />,
      },
      {
        label: (t) => t("skyblock.statPages.misc"),
        profile: (props) => <SkyBlockStatsProfile {...props} page="misc" />,
      },
    ],
  },
  gear: {
    title: (t) => t("skyblock.titles.gear"),
    sections: ["gear"],
    icons: getGearIcons,
    profile: SkyBlockGearProfile,
  },
  museum: {
    title: (t) => t("skyblock.titles.museum"),
    sections: ["museum"],
    profile: SkyBlockMuseumProfile,
  },
  rift: {
    title: (t) => t("skyblock.titles.rift"),
    sections: ["rift"],
    profile: SkyBlockRiftProfile,
  },
  experiments: {
    title: (t) => t("skyblock.titles.experiments"),
    sections: ["experiments"],
    profile: SkyBlockExperimentsProfile,
  },
  misc: {
    title: (t) => t("skyblock.titles.misc"),
    sections: ["misc"],
    profile: SkyBlockMiscProfile,
  },
} satisfies Record<string, SkyBlockCard>;

export type SkyBlockCardName = keyof typeof SKYBLOCK_CARDS;

export function getSkyBlockTitle(
  t: LocalizeFunction,
  profile: SkyBlockProfileView,
  card: SkyBlockCard
) {
  const cuteName = FORMATTED_PROFILES[profile.cuteName] ?? profile.cuteName;
  const { badge } = GAME_MODES[profile.gameMode];
  return `§l${FormattedGame.SKYBLOCK} §f${card.title(t)} §r(${cuteName}${badge}§r)`;
}

export function getSkyBlockBackground() {
  return getBackground("hypixel", "overall");
}
