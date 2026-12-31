/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { type SidebarItem, Table } from "#components";
import { LevelBar } from "./components/LevelBar.js";
import { POWDERS, type Powder } from "@statsify/skyblock";
import { PerkTree } from "./components/PerkTree.js";
import { formatFraction } from "./skyblock-format.js";
import { prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const POWDER_COLORS: Record<Powder, string> = {
  mithril: "§2",
  gemstone: "§d",
  glacite: "§b",
};

export const SkyBlockHotmProfile = ({ profile, t, ...card }: SkyBlockProfileProps<"hotm">) => {
  const {
    level,
    coreLevel,
    loadout,
    tokens,
    ability,
    powder,
    nodes,
    crystals,
    nucleusRuns,
    glacite,
  } = profile.member.hotm;

  // Hypixel also sends Pickobulus as pickaxe_toss, a name players don't know.
  const abilityId = ability === "pickaxe_toss" ? "pickobulus" : ability;

  const sidebar: SidebarItem[] = [
    [t("skyblock.tokensSpent"), formatFraction(t, tokens.spent, tokens.total, "§5"), "§5"],
    [t("skyblock.coreOfTheMountain"), t(coreLevel), "§6"],
    [t("skyblock.pickaxeAbility"), abilityId ? prettify(abilityId) : t("skyblock.none"), "§e"],
  ];

  if (loadout.total > 1)
    sidebar.unshift([t("skyblock.loadout"), t("skyblock.loadoutOf", loadout), "§b"]);

  sidebar.push([t("skyblock.lifetimeCommissions"), t(profile.player.commissions), "§2"]);

  const powderNames: Record<Powder, string> = {
    mithril: t("skyblock.powders.mithril"),
    gemstone: t("skyblock.powders.gemstone"),
    glacite: t("skyblock.powders.glacite"),
  };

  const powders = POWDERS.map((type) => {
    const color = POWDER_COLORS[type];
    const { total, spent } = powder[type];

    return (
      <box direction="column" location="center" width="100%">
        <text
          margin={{ top: 8, bottom: 4, left: 6, right: 6 }}
        >{`${color}${powderNames[type]}`}</text>
        <text margin={{ top: 0, bottom: 4, left: 10, right: 10 }}>{`§^3^${color}${t(total)}`}</text>
        <text
          margin={{ top: 0, bottom: 8, left: 10, right: 10 }}
        >{`§7${t("skyblock.spent")}: ${color}${t(spent)}`}</text>
      </box>
    );
  });

  const stats: [string, string, string][] = [
    [t("skyblock.crystalsPlaced"), t(crystals.placed), "§d"],
    [t("skyblock.nucleusRuns"), t(nucleusRuns), "§5"],
    [t("skyblock.corpsesLooted"), t(glacite.corpses), "§b"],
    [
      t("skyblock.fossilsDonated"),
      formatFraction(t, glacite.fossils, glacite.maxFossils, "§6"),
      "§6",
    ],
    [t("skyblock.mineshafts"), t(glacite.mineshafts), "§3"],
  ];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          {level.level > 0 ? (
            <LevelBar title={t("skyblock.hotmLevel")} level={level} color="§5" t={t} />
          ) : (
            <Empty text={t("skyblock.hotmLocked")} />
          )}
        </Table.tr>
        <Table.tr>{powders}</Table.tr>
        <Table.tr>
          <box width="100%" location="center">
            <PerkTree nodes={nodes} />
          </box>
          <box direction="column" location="center" width="100%">
            {stats.map(([name, value, color]) => (
              <text
                margin={{ top: 2, bottom: 2, left: 10, right: 10 }}
              >{`§7${name}: ${color}${value}`}</text>
            ))}
          </box>
        </Table.tr>
      </Table.table>
    </Card>
  );
};
