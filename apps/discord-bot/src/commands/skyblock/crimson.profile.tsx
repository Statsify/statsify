/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, EmptyCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { GridRows } from "./components/ItemGrid.js";
import { type ItemIcons, ItemSlot } from "./components/ItemSlot.js";
import { prettify } from "@statsify/util";
import type { DojoTest, Faction, KuudraTier, MemberView } from "@statsify/skyblock";
import type { LocalizeFunction } from "@statsify/discord";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const FACTION_COLORS: Record<Faction, string> = {
  mages: "§5",
  barbarians: "§c",
};

interface CrimsonTableProps {
  crimson: NonNullable<MemberView["crimson"]>;
  t: LocalizeFunction;
}

interface KuudraTableProps extends CrimsonTableProps {
  icons: ItemIcons;
}

const KuudraTable = ({ crimson, t, icons }: KuudraTableProps) => {
  const tierNames: Record<KuudraTier, string> = {
    none: t("skyblock.kuudraTiers.none"),
    hot: t("skyblock.kuudraTiers.hot"),
    burning: t("skyblock.kuudraTiers.burning"),
    fiery: t("skyblock.kuudraTiers.fiery"),
    infernal: t("skyblock.kuudraTiers.infernal"),
  };

  return (
    <Table.ts title={`§c${t("skyblock.kuudra")}`}>
      <Table.tr>
        {crimson.kuudra.map(({ tier, completions, texture }) => (
          <box direction="column" location="center" width="100%">
            <ItemSlot icon={icons.get(texture)} />
            <text margin={{ top: 4, bottom: 4 }}>{`§c${tierNames[tier]}`}</text>
            <text margin={{ top: 0, bottom: 4 }}>{`§^3^§f${t(completions)}`}</text>
          </box>
        ))}
      </Table.tr>
    </Table.ts>
  );
};

const DojoTable = ({ crimson, t }: CrimsonTableProps) => {
  const testNames: Record<DojoTest, string> = {
    mob_kb: t("skyblock.dojoTests.mob_kb"),
    wall_jump: t("skyblock.dojoTests.wall_jump"),
    archer: t("skyblock.dojoTests.archer"),
    sword_swap: t("skyblock.dojoTests.sword_swap"),
    snake: t("skyblock.dojoTests.snake"),
    lock_head: t("skyblock.dojoTests.lock_head"),
    fireball: t("skyblock.dojoTests.fireball"),
  };

  return (
    <Table.ts title={`§6${t("skyblock.dojo")}`}>
      <Table.tr>
        {crimson.dojo.map(({ test, points }) => (
          <Table.td title={testNames[test]} value={t(points)} color="§6" size="small" />
        ))}
      </Table.tr>
    </Table.ts>
  );
};

export const SkyBlockCrimsonProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const crimson = profile.member.crimson;

  if (!crimson) {
    return <EmptyCard {...card} name={profile.displayName} text={t("skyblock.noCrimson")} />;
  }

  const { faction, reputation } = crimson;

  const sidebar: SidebarItem[] = [
    [
      t("skyblock.faction"),
      faction ? `${FACTION_COLORS[faction]}${prettify(faction)}` : t("skyblock.none"),
      "§e",
    ],
    [t("skyblock.reputation.mages"), t(reputation.mages), FACTION_COLORS.mages],
    [t("skyblock.reputation.barbarians"), t(reputation.barbarians), FACTION_COLORS.barbarians],
    [t("skyblock.dojoPoints"), t(crimson.dojoPoints), "§6"],
  ];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <KuudraTable crimson={crimson} t={t} icons={icons} />
        <DojoTable crimson={crimson} t={t} />
        <Table.ts title={`§e${t("skyblock.minibosses")}`}>
          <GridRows columns={3}>
            {crimson.minibosses.map(({ boss, kills }) => (
              <Table.td title={prettify(boss)} value={t(kills)} color="§e" size="small" />
            ))}
          </GridRows>
        </Table.ts>
      </Table.table>
    </Card>
  );
};
