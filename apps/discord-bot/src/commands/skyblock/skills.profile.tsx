/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card, HiddenCard } from "./components/Card.js";
import { Table } from "#components";
import { Empty } from "./components/Empty.js";
import { GridRows } from "./components/ItemGrid.js";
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

export const SkyBlockSkillsProfile = ({ profile, t, ...card }: SkyBlockProfileProps<"skills">) => {
  const { skills } = profile.member;

  if (skills) {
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
      <Card
        {...card}
        name={profile.displayName}
        sidebar={[[t("skyblock.skillAverage"), t(skills.average), "§a"]]}
      >
        <Table.table>
          <LevelBarRows bars={bars} columns={3} />
        </Table.table>
      </Card>
    );
  }

  const highestSkills: Partial<Record<Skill, number>> = profile.newProfile ? {} : profile.player;
  const highest = SKILLS.map((name) => ({ name, level: highestSkills[name] ?? 0 })).filter(
    ({ level }) => level > 0
  );

  if (highest.length === 0) {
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

  return (
    <Card {...card} name={profile.displayName}>
      <Table.table>
        <Table.ts title={`§7${t("skyblock.highestOnAnyProfile")}`}>
          <GridRows columns={3}>
            {highest.map(({ name, level }) => (
              <Table.td
                title={prettify(name)}
                value={t(level)}
                color={SKILL_COLORS[name]}
                size="small"
              />
            ))}
          </GridRows>
        </Table.ts>
      </Table.table>
      <Empty text={t("skyblock.profileSkillsHidden")} color="§c" />
    </Card>
  );
};
