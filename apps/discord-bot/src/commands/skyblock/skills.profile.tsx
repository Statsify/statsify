/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { type LevelBarProps, LevelBarRows } from "./components/LevelBar.js";
import { SKILLS, type Skill } from "@statsify/skyblock";
import { prettify } from "@statsify/util";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

const SKILL_COLORS: Record<Skill, string> = {
  farming: "§e",
  mining: "§7",
  combat: "§c",
  foraging: "§2",
  fishing: "§3",
  enchanting: "§5",
  alchemy: "§d",
  taming: "§a",
  carpentry: "§6",
  hunting: "§b",
  runecrafting: "§d",
  social: "§a",
};

export const SkyBlockSkillsProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const { skills } = profile.member;

  if (!skills) {
    return (
      <HiddenCard
        {...card}
        profile={profile}
        setting="skills"
        empty={t("skyblock.noSkills")}
        t={t}
      />
    );
  }

  const sidebar: SidebarItem[] = [[t("skyblock.skillAverage"), t(skills.average), "§a"]];

  const bars = SKILLS.map((name): LevelBarProps => {
    const level = skills.skills[name];
    const maxed = level.xpForNext === undefined;
    const xp = t(Math.floor(level.xpCurrent));

    return {
      title: prettify(name),
      level,
      color: SKILL_COLORS[name],
      t,
      notes: maxed && level.xpCurrent > 0 ? [`§7${t("skyblock.xpPastMax", { xp })}`] : [],
    };
  });

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <LevelBarRows bars={bars} columns={3} />
      </Table.table>
    </Card>
  );
};
