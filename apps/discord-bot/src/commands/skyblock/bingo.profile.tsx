/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { arrayGroup, formatTime } from "@statsify/util";
import { formatFraction } from "./skyblock-format.js";
import type { BingoGoal, BingoView, PlayerRef } from "@statsify/skyblock";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import type { LocalizeFunction } from "@statsify/discord";

interface SkyBlockBingoProfileProps extends Omit<BaseProfileProps, "player" | "time"> {
  bingo: PlayerRef & BingoView;
  now: number;
  title: string;
}

const COLUMNS = 5;
const LINE_LENGTH = 12;

function getGoalColor({ community, completed }: BingoGoal) {
  if (community) return "§6";
  return completed ? "§a" : "§7";
}

const splitGoalName = (name: string) => {
  const spaces = [...name.matchAll(/ /g)].map(({ index }) => index);

  if (name.length <= LINE_LENGTH || spaces.length === 0) return [name];

  const middle = name.length / 2;
  const [split] = spaces.toSorted((a, b) => Math.abs(a - middle) - Math.abs(b - middle));

  return [name.slice(0, split), name.slice(split + 1)];
};

interface GoalCellProps {
  goal: BingoGoal;
  lines: string[];
  t: LocalizeFunction;
}

const GoalCell = ({ goal, lines, t }: GoalCellProps) => {
  const color = getGoalColor(goal);
  const status = goal.community
    ? t("skyblock.bingo.tier", goal.community)
    : t(goal.completed ? "skyblock.bingo.done" : "skyblock.bingo.open");

  return (
    <box direction="column" location="center" width="100%" padding={{ left: 5, right: 5 }}>
      <>
        {lines.map((line, index) => (
          <text margin={{ top: index === 0 ? 6 : 0, bottom: 2, left: 1, right: 1 }}>
            {line && `${color}${line}`}
          </text>
        ))}
      </>
      <text margin={{ top: 0, bottom: 6 }}>{`${color}${status}`}</text>
    </box>
  );
};

interface GoalRowProps {
  goals: BingoGoal[];
  t: LocalizeFunction;
}

const GoalRow = ({ goals, t }: GoalRowProps) => {
  const names = goals.map(({ name }) => splitGoalName(name));
  const hasSplitName = names.some((lines) => lines.length > 1);

  return (
    <Table.tr>
      {goals.map((goal, index) => {
        const lines = names[index];
        const paddedLines = hasSplitName && lines.length === 1 ? ["", ...lines] : lines;

        return <GoalCell goal={goal} lines={paddedLines} t={t} />;
      })}
    </Table.tr>
  );
};

export const SkyBlockBingoProfile = ({ bingo, now, t, ...card }: SkyBlockBingoProfileProps) => {
  const { player, goals, end } = bingo;
  const personal = goals.filter(({ community }) => !community).length;

  const sidebar: SidebarItem[] = [
    [t("skyblock.bingo.points"), t(player?.points ?? 0), "§6"],
    [t("skyblock.bingo.goals"), formatFraction(t, player?.completed ?? 0, personal), "§a"],
    [t("skyblock.bingo.events"), t(player?.events ?? 0), "§d"],
    [
      t("skyblock.bingo.timeLeft"),
      now < end ? formatTime(end - now, { entries: 2 }) : t("skyblock.bingo.over"),
      "§e",
    ],
  ];

  return (
    <Card {...card} name={bingo.displayName} sidebar={sidebar}>
      <Table.table>
        {arrayGroup(goals, COLUMNS).map((row) => (
          <GoalRow goals={row} t={t} />
        ))}
      </Table.table>
    </Card>
  );
};
