/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FormattedGame } from "@statsify/schemas";
import { SkyBlockAccessoriesProfile, getTopInactive } from "./accessories.profile.js";
import { SkyBlockAttributesProfile } from "./attributes.profile.js";
import { SkyBlockBestiaryProfile } from "./bestiary.profile.js";
import { SkyBlockChocolateProfile } from "./chocolate.profile.js";
import { SkyBlockCollectionsProfile, getCategoryItems } from "./collections.profile.js";
import { SkyBlockCrimsonProfile } from "./crimson.profile.js";
import { SkyBlockDungeonsProfile, SkyBlockEssenceProfile } from "./dungeons.profile.js";
import { SkyBlockExperimentsProfile } from "./experiments.profile.js";
import { SkyBlockFishingProfile } from "./fishing.profile.js";
import { SkyBlockGearProfile, getGearItems } from "./gear.profile.js";
import { SkyBlockGardenProfile } from "./garden.profile.js";
import { SkyBlockHotfProfile } from "./hotf.profile.js";
import { SkyBlockHotmProfile } from "./hotm.profile.js";
import { SkyBlockJacobProfile } from "./jacob.profile.js";
import { SkyBlockMinionsProfile } from "./minions.profile.js";
import { SkyBlockMiscProfile } from "./misc.profile.js";
import { SkyBlockMuseumProfile } from "./museum.profile.js";
import { SkyBlockNetworthProfile } from "./networth.profile.js";
import { SkyBlockPetsProfile, getPetItems } from "./pets.profile.js";
import { SkyBlockRiftProfile } from "./rift.profile.js";
import { SkyBlockSkillsProfile } from "./skills.profile.js";
import { SkyBlockSlayersProfile } from "./slayers.profile.js";
import { SkyBlockStatsProfile } from "./stats.profile.js";
import { SkyBlockSummaryProfile } from "./summary.profile.js";
import { prettify } from "@statsify/util";
import { COLLECTION_CATEGORIES, formatProfileName } from "@statsify/skyblock";
import { getBackground } from "@statsify/assets";
import type { MemberView, ProfileSummary, SkyBlockSection } from "@statsify/skyblock";
import type { LocalizationString, LocalizeFunction } from "@statsify/discord";
import type { TexturedItem } from "./components/ItemSlot.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export type SkyBlockProfile<S extends SkyBlockSection = SkyBlockSection> = (
  props: SkyBlockProfileProps<S>
) => JSX.Element;

export interface SkyBlockCard<S extends SkyBlockSection = SkyBlockSection> {
  title: (t: LocalizeFunction) => string;
  sections: S[];
  icons?: (member: Pick<MemberView, S>) => TexturedItem[] | undefined;
  profile: SkyBlockProfile<S> | SkyBlockSubPage<S>[];
}

interface SkyBlockSubPage<S extends SkyBlockSection> {
  label: LocalizationString;
  profile: SkyBlockProfile<S>;
  icons?: SkyBlockCard<S>["icons"];
}

// Checks that a card reads only the sections it lists, since the API sends no others.
const defineCard = <S extends SkyBlockSection>(
  card: Pick<SkyBlockCard<S>, "sections"> & Omit<SkyBlockCard<NoInfer<S>>, "sections">
): SkyBlockCard<S> => card;

export const SKYBLOCK_CARDS = {
  profile: defineCard({
    title: (t) => t("skyblock.titles.profile"),
    sections: ["level", "skills", "dungeons", "slayers", "accessories", "networth"],
    profile: SkyBlockSummaryProfile,
  }),
  networth: defineCard({
    title: (t) => t("skyblock.titles.networth"),
    sections: ["networth"],
    icons: ({ networth }) => networth.topItems,
    profile: SkyBlockNetworthProfile,
  }),
  skills: defineCard({
    title: (t) => t("skyblock.titles.skills"),
    sections: ["skills"],
    profile: SkyBlockSkillsProfile,
  }),
  pets: defineCard({
    title: (t) => t("skyblock.titles.pets"),
    sections: ["pets", "missingPets"],
    profile: [
      {
        label: (t) => t("skyblock.pets"),
        profile: (props) => <SkyBlockPetsProfile {...props} page="owned" />,
        icons: getPetItems,
      },
      {
        label: (t) => t("skyblock.missingPets"),
        profile: (props) => <SkyBlockPetsProfile {...props} page="missing" />,
        icons: ({ missingPets }) => missingPets.pets,
      },
    ],
  }),
  hotm: defineCard({
    title: (t) => t("skyblock.titles.hotm"),
    sections: ["hotm"],
    profile: SkyBlockHotmProfile,
  }),
  slayers: defineCard({
    title: (t) => t("skyblock.titles.slayers"),
    sections: ["slayers"],
    profile: SkyBlockSlayersProfile,
  }),
  dungeons: defineCard({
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
  }),
  accessories: defineCard({
    title: (t) => t("skyblock.titles.accessories"),
    sections: ["accessories"],
    profile: [
      {
        label: (t) => t("skyblock.accessories"),
        profile: (props) => <SkyBlockAccessoriesProfile {...props} page="missing" />,
        icons: ({ accessories }) =>
          accessories ? [...accessories.nextTiers, ...accessories.missing] : [],
      },
      {
        label: (t) => t("skyblock.inactive"),
        profile: (props) => <SkyBlockAccessoriesProfile {...props} page="inactive" />,
        icons: getTopInactive,
      },
    ],
  }),
  crimson: defineCard({
    title: (t) => t("skyblock.titles.crimson"),
    sections: ["crimson"],
    icons: ({ crimson }) => crimson?.kuudra,
    profile: SkyBlockCrimsonProfile,
  }),
  fishing: defineCard({
    title: (t) => t("skyblock.titles.fishing"),
    sections: ["fishing"],
    profile: [
      {
        label: (t) => t("skyblock.trophyFish"),
        profile: (props) => <SkyBlockFishingProfile {...props} page="trophyFish" />,
        icons: ({ fishing }) => fishing?.trophyFish,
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
  }),
  jacob: defineCard({
    title: (t) => t("skyblock.titles.jacob"),
    sections: ["jacob"],
    icons: ({ jacob }) => jacob?.crops,
    profile: SkyBlockJacobProfile,
  }),
  garden: defineCard({
    title: (t) => t("skyblock.titles.garden"),
    sections: ["garden"],
    icons: ({ garden }) => garden?.garden?.crops,
    profile: SkyBlockGardenProfile,
  }),
  chocolate: defineCard({
    title: (t) => t("skyblock.titles.chocolate"),
    sections: ["chocolate"],
    profile: SkyBlockChocolateProfile,
  }),
  hotf: defineCard({
    title: (t) => t("skyblock.titles.hotf"),
    sections: ["hotf"],
    profile: SkyBlockHotfProfile,
  }),
  collections: defineCard({
    title: (t) => t("skyblock.titles.collections"),
    sections: ["collections"],
    profile: COLLECTION_CATEGORIES.map((category) => ({
      label: () => prettify(category),
      profile: (props: SkyBlockProfileProps<"collections">) => (
        <SkyBlockCollectionsProfile {...props} category={category} />
      ),
      icons: ({ collections }: Pick<MemberView, "collections">) =>
        getCategoryItems(collections, category),
    })),
  }),
  minions: defineCard({
    title: (t) => t("skyblock.titles.minions"),
    sections: ["minions"],
    icons: ({ minions }) => minions.minions,
    profile: SkyBlockMinionsProfile,
  }),
  bestiary: defineCard({
    title: (t) => t("skyblock.titles.bestiary"),
    sections: ["bestiary"],
    profile: SkyBlockBestiaryProfile,
  }),
  stats: defineCard({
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
  }),
  attributes: defineCard({
    title: (t) => t("skyblock.titles.attributes"),
    sections: ["attributes"],
    profile: SkyBlockAttributesProfile,
  }),
  gear: defineCard({
    title: (t) => t("skyblock.titles.gear"),
    sections: ["gear"],
    icons: getGearItems,
    profile: SkyBlockGearProfile,
  }),
  museum: defineCard({
    title: (t) => t("skyblock.titles.museum"),
    sections: ["museum"],
    profile: SkyBlockMuseumProfile,
  }),
  rift: defineCard({
    title: (t) => t("skyblock.titles.rift"),
    sections: ["rift"],
    profile: SkyBlockRiftProfile,
  }),
  experiments: defineCard({
    title: (t) => t("skyblock.titles.experiments"),
    sections: ["experiments"],
    profile: SkyBlockExperimentsProfile,
  }),
  misc: defineCard({
    title: (t) => t("skyblock.titles.misc"),
    sections: ["misc"],
    profile: SkyBlockMiscProfile,
  }),
} satisfies Record<string, SkyBlockCard>;

export type SkyBlockCardName = keyof typeof SKYBLOCK_CARDS;

export const getSkyBlockHeading = (title: string) => `§l${FormattedGame.SKYBLOCK} §f${title}`;

export function getSkyBlockTitle(t: LocalizeFunction, profile: ProfileSummary, card: SkyBlockCard) {
  return {
    title: getSkyBlockHeading(card.title(t)),
    subtitle: `§r(${formatProfileName(profile)}§r)`,
  };
}

export function getSkyBlockBackground() {
  return getBackground("hypixel", "overall");
}
