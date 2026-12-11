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
import { SkyBlockAttributesProfile, SkyBlockStatsProfile } from "./stats.profile.js";
import {
  SkyBlockBestiaryProfile,
  SkyBlockCollectionsProfile,
  SkyBlockMinionsProfile,
  getCollectionIcons,
  getMinionIcons,
} from "./collections.profile.js";
import { SkyBlockChocolateProfile } from "./chocolate.profile.js";
import { SkyBlockCrimsonProfile, getCrimsonIcons } from "./crimson.profile.js";
import { SkyBlockDungeonsProfile, SkyBlockEssenceProfile } from "./dungeons.profile.js";
import {
  SkyBlockExperimentsProfile,
  SkyBlockMiscProfile,
  SkyBlockRiftProfile,
  getConsumableIcons,
} from "./misc.profile.js";
import { SkyBlockFishingProfile, getTrophyFishIcons } from "./fishing.profile.js";
import { SkyBlockGearProfile, SkyBlockMuseumProfile, getGearIcons } from "./gear.profile.js";
import { SkyBlockGardenProfile, getGardenIcons } from "./garden.profile.js";
import { SkyBlockHotfProfile } from "./hotf.profile.js";
import { SkyBlockHotmProfile } from "./hotm.profile.js";
import { SkyBlockJacobProfile, getJacobIcons } from "./jacob.profile.js";
import { SkyBlockLevelProfile, getLevelIcons } from "./level.profile.js";
import { SkyBlockNetworthProfile, getNetworthIcons } from "./networth.profile.js";
import { SkyBlockPetsProfile, getPetIcons } from "./pets.profile.js";
import { SkyBlockValuesProfile, getMissingPetIcons } from "./values.profile.js";
import { SkyBlockSkillsProfile } from "./skills.profile.js";
import { SkyBlockSlayersProfile } from "./slayers.profile.js";
import { SkyBlockSummaryProfile } from "./summary.profile.js";
import { prettify } from "@statsify/util";
import { COLLECTION_CATEGORIES, formatProfileName } from "@statsify/skyblock/display";
import { getBackground } from "@statsify/assets";
import type {
  ItemTexture,
  MemberView,
  SkyBlockProfileView,
  SkyBlockSection,
} from "@statsify/skyblock";
import type { LocalizationString, LocalizeFunction } from "@statsify/discord";
import type { CardSetting } from "./components/EmptySection.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export type SkyBlockProfile = (props: SkyBlockProfileProps) => JSX.Element;

export interface SkyBlockCard {
  title: (t: LocalizeFunction) => string;
  sections: SkyBlockSection[];
  settings: CardSetting[];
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
    settings: ["skills", "inventory", "personalVault", "banking"],
    profile: SkyBlockSummaryProfile,
  },
  networth: {
    title: (t) => t("skyblock.titles.networth"),
    sections: ["networth"],
    settings: ["inventory", "personalVault", "banking"],
    icons: getNetworthIcons,
    profile: SkyBlockNetworthProfile,
  },
  skills: {
    title: (t) => t("skyblock.titles.skills"),
    sections: ["skills"],
    settings: ["skills"],
    profile: SkyBlockSkillsProfile,
  },
  pets: {
    title: (t) => t("skyblock.titles.pets"),
    sections: ["pets"],
    settings: [],
    icons: getPetIcons,
    profile: SkyBlockPetsProfile,
  },
  hotm: {
    title: (t) => t("skyblock.titles.hotm"),
    sections: ["hotm"],
    settings: [],
    profile: SkyBlockHotmProfile,
  },
  slayers: {
    title: (t) => t("skyblock.titles.slayers"),
    sections: ["slayers"],
    settings: [],
    profile: SkyBlockSlayersProfile,
  },
  dungeons: {
    title: (t) => t("skyblock.titles.dungeons"),
    sections: ["dungeons"],
    settings: [],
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
    settings: ["inventory"],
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
    settings: ["inventory"],
    icons: getLevelIcons,
    profile: SkyBlockLevelProfile,
  },
  crimson: {
    title: (t) => t("skyblock.titles.crimson"),
    sections: ["crimson"],
    settings: [],
    icons: getCrimsonIcons,
    profile: SkyBlockCrimsonProfile,
  },
  fishing: {
    title: (t) => t("skyblock.titles.fishing"),
    sections: ["fishing"],
    settings: [],
    profile: [
      {
        label: (t) => t("skyblock.trophyFish"),
        profile: (props) => <SkyBlockFishingProfile {...props} page="trophyFish" />,
        icons: getTrophyFishIcons,
      },
      {
        label: (t) => t("skyblock.trophyFrogs"),
        profile: (props) => <SkyBlockFishingProfile {...props} page="trophyFrogs" />,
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
    settings: [],
    icons: getJacobIcons,
    profile: SkyBlockJacobProfile,
  },
  garden: {
    title: (t) => t("skyblock.titles.garden"),
    sections: ["garden"],
    settings: [],
    icons: getGardenIcons,
    profile: SkyBlockGardenProfile,
  },
  chocolate: {
    title: (t) => t("skyblock.titles.chocolate"),
    sections: ["chocolate"],
    settings: [],
    profile: SkyBlockChocolateProfile,
  },
  hotf: {
    title: (t) => t("skyblock.titles.hotf"),
    sections: ["hotf"],
    settings: [],
    profile: SkyBlockHotfProfile,
  },
  collections: {
    title: (t) => t("skyblock.titles.collections"),
    sections: ["collections"],
    settings: ["collections"],
    profile: COLLECTION_CATEGORIES.map((category) => ({
      label: () => prettify(category),
      profile: (props: SkyBlockProfileProps) => (
        <SkyBlockCollectionsProfile {...props} category={category} />
      ),
      icons: getCollectionIcons(category),
    })),
  },
  minions: {
    title: (t) => t("skyblock.titles.minions"),
    sections: ["minions"],
    settings: [],
    icons: getMinionIcons,
    profile: SkyBlockMinionsProfile,
  },
  bestiary: {
    title: (t) => t("skyblock.titles.bestiary"),
    sections: ["bestiary"],
    settings: [],
    profile: SkyBlockBestiaryProfile,
  },
  stats: {
    title: (t) => t("skyblock.titles.stats"),
    sections: ["stats"],
    settings: ["skills", "inventory"],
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
  attributes: {
    title: (t) => t("skyblock.titles.attributes"),
    sections: ["attributes"],
    settings: [],
    profile: SkyBlockAttributesProfile,
  },
  gear: {
    title: (t) => t("skyblock.titles.gear"),
    sections: ["gear"],
    settings: ["inventory"],
    icons: getGearIcons,
    profile: SkyBlockGearProfile,
  },
  museum: {
    title: (t) => t("skyblock.titles.museum"),
    sections: ["museum"],
    settings: [],
    profile: SkyBlockMuseumProfile,
  },
  rift: {
    title: (t) => t("skyblock.titles.rift"),
    sections: ["rift"],
    settings: [],
    profile: SkyBlockRiftProfile,
  },
  experiments: {
    title: (t) => t("skyblock.titles.experiments"),
    sections: ["experiments"],
    settings: [],
    profile: SkyBlockExperimentsProfile,
  },
  misc: {
    title: (t) => t("skyblock.titles.misc"),
    sections: ["misc"],
    settings: [],
    icons: getConsumableIcons,
    profile: SkyBlockMiscProfile,
  },
  values: {
    title: (t) => t("skyblock.titles.values"),
    sections: ["values"],
    settings: ["inventory"],
    icons: getMissingPetIcons,
    profile: SkyBlockValuesProfile,
  },
} satisfies Record<string, SkyBlockCard>;

export type SkyBlockCardName = keyof typeof SKYBLOCK_CARDS;

export const getSkyBlockHeading = (title: string) => `§l${FormattedGame.SKYBLOCK} §f${title}`;

export function getSkyBlockTitle(
  t: LocalizeFunction,
  profile: SkyBlockProfileView,
  card: SkyBlockCard
) {
  // The Header puts the profile on its own line only where that's narrower.
  return `${getSkyBlockHeading(card.title(t))}\n§r(${formatProfileName(profile)}§r)`;
}

export function getSkyBlockBackground() {
  // getBackground throws for SkyBlock, which has no backgrounds yet.
  return getBackground("hypixel", "overall");
}
