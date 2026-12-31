/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { FormattedGame } from "@statsify/schemas";
import { SkyBlockAccessoriesProfile } from "./accessories.profile.js";
import { SkyBlockDungeonsProfile } from "./dungeons.profile.js";
import { SkyBlockHotmProfile } from "./hotm.profile.js";
import { SkyBlockNetworthProfile } from "./networth.profile.js";
import { SkyBlockPetsProfile, getTopPets } from "./pets.profile.js";
import { SkyBlockSkillsProfile } from "./skills.profile.js";
import { SkyBlockSlayersProfile } from "./slayers.profile.js";
import { SkyBlockSummaryProfile } from "./summary.profile.js";
import { formatProfileName } from "@statsify/skyblock";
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
  profile: SkyBlockProfile<S> | { label: LocalizationString; profile: SkyBlockProfile<S> }[];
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
    sections: ["pets"],
    icons: getTopPets,
    profile: SkyBlockPetsProfile,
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
    ],
  }),
  accessories: defineCard({
    title: (t) => t("skyblock.titles.accessories"),
    sections: ["accessories"],
    icons: ({ accessories }) => accessories?.missing,
    profile: SkyBlockAccessoriesProfile,
  }),
} satisfies Record<string, SkyBlockCard>;

export type SkyBlockCardName = keyof typeof SKYBLOCK_CARDS;

export function getSkyBlockTitle(t: LocalizeFunction, profile: ProfileSummary, card: SkyBlockCard) {
  return `§l${FormattedGame.SKYBLOCK} §f${card.title(t)} §r(${formatProfileName(profile)}§r)`;
}

export function getSkyBlockBackground() {
  return getBackground("hypixel", "overall");
}
