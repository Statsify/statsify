/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import type { SidebarItem } from "#components";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { RARITY_COLORS, formatMarketNote } from "./skyblock-format.js";
import type { MemberView } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const PETS_SHOWN = 18;

// The section sorts the active pet first, then by rarity and XP.
const getTopPets = ({ pets }: MemberView) => pets!.pets.slice(0, PETS_SHOWN);

interface SkyBlockPetsProfileProps extends SkyBlockProfileProps {
  page: keyof typeof TABLES;
}

export const getPetItems = (member: MemberView) =>
  getTopPets(member).flatMap((pet) => [pet, { texture: pet.heldItemTexture }]);

export const SkyBlockPetsProfile = ({
  profile,
  t,
  icons,
  page,
  ...card
}: SkyBlockPetsProfileProps) => {
  const { score, active, pets, totalXp } = profile.member.pets!;
  const missingPets = profile.member.missingPets!;

  const sidebar: SidebarItem[] = [
    [t("skyblock.petScore"), t(score), "§b"],
    [t("skyblock.pets"), t(pets.length), "§a"],
    [t("skyblock.missingPets"), t(missingPets.count), "§d"],
    [t("skyblock.totalPetXp"), t(Math.floor(totalXp)), "§d"],
    [
      t("skyblock.activePet"),
      active ? `${RARITY_COLORS[active.rarity]}${active.name}` : t("skyblock.none"),
      "§e",
    ],
  ];

  const PageTable = TABLES[page];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <PageTable profile={profile} t={t} icons={icons} />
    </Card>
  );
};

type PetTableProps = Pick<SkyBlockProfileProps, "profile" | "t" | "icons">;

const MissingPetTable = ({ profile, t, icons }: PetTableProps) => {
  const missingPets = profile.member.missingPets!;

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
      name: `${RARITY_COLORS[pet.rarity]}${pet.name}`,
      value: pet.candyUsed > 0 ? `${level} §8• §c${candy}` : level,
    };
  });

  if (items.length === 0) return <Empty text={t("skyblock.noPets")} />;

  return <ItemGrid items={items} icons={icons} columns={3} stacked padLastRow />;
};

const TABLES = {
  owned: OwnedPetTable,
  missing: MissingPetTable,
};
