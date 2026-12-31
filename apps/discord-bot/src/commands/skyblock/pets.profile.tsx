/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { If, type SidebarItem } from "#components";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import type { MemberView, PetView } from "@statsify/skyblock";
import { RARITY_COLORS, formatMarketNote } from "./skyblock-format.js";
import { StatLines } from "./components/StatLines.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const PETS_SHOWN = 18;

// The section sorts the active pet first, then by rarity and XP.
const getTopPets = ({ pets }: Pick<MemberView, "pets">) => pets.pets.slice(0, PETS_SHOWN);

const formatPetName = ({ name, rarity, skinColor, skinRarity }: PetView) => {
  const starColor = skinColor ?? (skinRarity && RARITY_COLORS[skinRarity]);
  return `${RARITY_COLORS[rarity]}${name}${starColor ? `${starColor} ✦` : ""}`;
};

interface SkyBlockPetsProfileProps extends SkyBlockProfileProps<"pets" | "missingPets"> {
  page: keyof typeof TABLES;
}

export const getPetItems = (member: Pick<MemberView, "pets">) =>
  getTopPets(member).flatMap((pet) => [pet, { texture: pet.heldItemTexture }]);

export const SkyBlockPetsProfile = ({
  profile,
  t,
  icons,
  page,
  ...card
}: SkyBlockPetsProfileProps) => {
  const { score, active, pets, totalXp, skinned, candyUsed } = profile.member.pets;
  const missingPets = profile.member.missingPets;

  const sidebar: SidebarItem[] = [
    [t("skyblock.petScore"), t(score), "§b"],
    [t("skyblock.pets"), t(pets.length), "§a"],
    [t("skyblock.missingPets"), t(missingPets.count), "§d"],
    [t("skyblock.skinnedPets"), t(skinned), "§d"],
    [t("skyblock.totalPetXp"), t(Math.floor(totalXp)), "§d"],
    [t("skyblock.petCandyUsed"), t(candyUsed), "§c"],
    [t("skyblock.activePet"), active ? formatPetName(active) : t("skyblock.none"), "§e"],
  ];

  const PageTable = TABLES[page];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <PageTable profile={profile} t={t} icons={icons} />
    </Card>
  );
};

type PetTableProps = Pick<SkyBlockProfileProps<"pets" | "missingPets">, "profile" | "t" | "icons">;

const MissingPetTable = ({ profile, t, icons }: PetTableProps) => {
  const missingPets = profile.member.missingPets;

  const items = missingPets.pets.map(({ texture, name, rarity, price, points }) => ({
    texture,
    name: `${RARITY_COLORS[rarity]}${name} §7+${t(points)}`,
    value: price === undefined ? "" : `§6${t(Math.floor(price))}`,
  }));

  return (
    <>
      {items.length > 0 ? (
        <ItemGrid items={items} icons={icons} columns={3} stacked />
      ) : (
        <Empty text={t("skyblock.noMissingPets")} />
      )}
      <Empty text={formatMarketNote(t, missingPets, profile.gameMode)} />
    </>
  );
};

const OwnedPetTable = ({ profile, t, icons }: PetTableProps) => {
  const items = getTopPets(profile.member).map((pet) => {
    const level = `§7${t("skyblock.petLevel", { level: t(pet.level.level) })}`;
    const candy = t("skyblock.candyUsed", { candy: t(pet.candyUsed) });

    return {
      texture: pet.texture,
      badge: pet.heldItemTexture,
      name: formatPetName(pet),
      value: pet.candyUsed > 0 ? `${level} §8• §c${candy}` : level,
    };
  });

  return (
    <>
      <If condition={profile.member.pets.activeStats}>
        {(stats) => <StatLines label={t("skyblock.activePet")} stats={stats} t={t} />}
      </If>
      {items.length > 0 ? (
        <ItemGrid items={items} icons={icons} columns={3} stacked padLastRow />
      ) : (
        <Empty text={t("skyblock.noPets")} />
      )}
    </>
  );
};

const TABLES = {
  owned: OwnedPetTable,
  missing: MissingPetTable,
};
