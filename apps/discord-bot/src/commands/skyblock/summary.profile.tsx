/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Progression } from "@statsify/schemas";
import { type SidebarItem, Table, formatProgression } from "#components";
import { format } from "date-fns";
import { formatFraction } from "./skyblock-format.js";
import { prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockSummaryProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const { level, skills, dungeons, slayers, accessories, networth } = profile.member;

  const missing = (color: string) =>
    profile.newProfile ? { value: t(0), color } : { value: t("skyblock.apiOff"), color: "§c" };
  const bank =
    profile.bank === undefined
      ? missing("§6")
      : {
          value: formatFraction(t, Math.floor(profile.bank), profile.bankLimit, "§6"),
          color: "§6",
        };
  const networthHidden = networth!.noInventory && !profile.newProfile;

  const { xpCurrent, xpForNext } = level!;
  const currentLevel = `§8[${profile.levelColor}${profile.level}§8]`;
  const description = `§7${t("stats.level")}: ${currentLevel}\n${formatProgression({
    t,
    label: t("skyblock.xp"),
    progression: new Progression(xpCurrent, xpForNext!),
    currentLevel,
    nextLevel: `§8[${profile.nextLevelColor}${profile.level + 1}§8]`,
  })}`;

  const sidebar: SidebarItem[] = [
    [t("skyblock.purse"), t(Math.floor(profile.purse)), "§6"],
    [t("skyblock.bank"), bank.value, bank.color],
  ];

  const { personalBank, personalBankLimit } = profile;

  if (personalBank !== undefined && personalBankLimit !== undefined) {
    sidebar.push([
      t("skyblock.personalBank"),
      formatFraction(t, Math.floor(personalBank), personalBankLimit, "§6"),
      "§6",
    ]);
  }

  sidebar.push([t("skyblock.bankTier"), prettify(profile.bankTier), "§6"]);

  const { firstJoin = 0, maxFairySouls = 0 } = profile;
  const joined = firstJoin > 0 ? format(firstJoin, "MM/dd/yy") : t("skyblock.none");

  const { current, left, invited } = profile.members;
  const coop = [t(current)];

  if (left > 0) coop.push(`§7${t("skyblock.membersLeft", { count: left })}`);
  if (invited > 0) coop.push(`§7${t("skyblock.membersInvited", { count: invited })}`);

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar} description={description}>
      <Table.table>
        <Table.tr>
          <Table.td
            title={t("skyblock.networth")}
            {...(networthHidden
              ? missing("§6")
              : { value: t(Math.floor(networth!.total)), color: "§6" })}
          />
          <Table.td
            title={t("skyblock.nonCosmeticNetworth")}
            {...(networthHidden
              ? missing("§e")
              : { value: t(Math.floor(networth!.nonCosmetic)), color: "§e" })}
          />
        </Table.tr>
        <Table.tr>
          <Table.td
            title={t("skyblock.skillAverage")}
            {...(skills ? { value: t(skills.average), color: "§a" } : missing("§a"))}
          />
          <Table.td
            title={t("skyblock.catacombs")}
            value={t(dungeons!.catacombs.level)}
            color="§c"
          />
          <Table.td
            title={t("skyblock.classAverage")}
            value={t(dungeons!.classAverage)}
            color="§2"
          />
        </Table.tr>
        <Table.tr>
          <Table.td title={t("skyblock.slayerXp")} value={t(slayers!.xp)} color="§5" />
          <Table.td
            title={t("skyblock.accessoryPower")}
            {...(accessories
              ? { value: t(accessories.accessoryPower), color: "§d" }
              : missing("§d"))}
          />
          <Table.td
            title={t("skyblock.fairySouls")}
            value={
              maxFairySouls > 0
                ? formatFraction(t, profile.fairySouls, maxFairySouls)
                : t(profile.fairySouls)
            }
            color="§d"
          />
        </Table.tr>
        <Table.tr>
          <Table.td title={t("skyblock.firstJoin")} value={joined} color="§b" />
          <Table.td title={t("skyblock.coopMembers")} value={coop.join(" §8• ")} color="§e" />
        </Table.tr>
      </Table.table>
    </Card>
  );
};
