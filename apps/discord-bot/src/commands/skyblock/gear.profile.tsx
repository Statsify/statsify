/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import type { SidebarItem } from "#components";
import type { GearSection, ItemView, MemberView, Slots } from "@statsify/skyblock";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const WEAPON_LIMIT = 4;

const getFilledSlots = (slots: Slots) => slots.filter((item): item is ItemView => item !== null);

const getGearKinds = (gear: GearSection) => [
  getFilledSlots(gear.armor),
  getFilledSlots(gear.equipment),
  gear.weapons.slice(0, WEAPON_LIMIT),
];

export const getGearItems = ({ gear }: MemberView) => (gear ? getGearKinds(gear).flat() : []);

export const SkyBlockGearProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const { gear } = profile.member;

  if (!gear) {
    return (
      <HiddenCard
        {...card}
        profile={profile}
        setting="inventory"
        empty={t("skyblock.noGear")}
        t={t}
      />
    );
  }

  const sidebar: SidebarItem[] = [
    [t("skyblock.wardrobeSets"), t(gear.wardrobeSets), "§b"],
    [t("skyblock.equipmentSets"), t(gear.equipmentSets), "§b"],
    [t("skyblock.weapons"), t(gear.weapons.length), "§c"],
  ];

  const kinds = getGearKinds(gear).filter((kind) => kind.length > 0);

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      {kinds.length > 0 ? (
        kinds.map((kind) => (
          <ItemGrid
            items={kind.map(({ texture, name }) => ({ texture, name, value: "" }))}
            icons={icons}
            padLastRow
          />
        ))
      ) : (
        <Empty text={t("skyblock.noGear")} />
      )}
    </Card>
  );
};
