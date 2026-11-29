/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import {
  CATEGORIES,
  CATEGORY_ICONS,
  DIFFICULTIES,
  DIFFICULTY_COLORS,
  FormattedCategories,
} from "./board-search";
import {
  type Category,
  type Difficulty,
  type Reward,
  type Task,
  boards,
} from "./boards";
import { Divider } from "~/components/ui/divider";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { SkinHead } from "~/components/ui/skin";
import { Tab, Tabs } from "~/components/ui/tabs";
import { cn } from "~/lib/util";
import { getRouteApi } from "@tanstack/react-router";
import { prettify } from "@statsify/util/util";
import type { BingoPlayer } from "./bingo-data";
import type { ComponentProps } from "react";

type BingoStats = Record<string, number>;

type TaskInfo = Pick<Task, "game" | "name" | "description" | "progress">;

const route = getRouteApi("/{-$locale}/player/$name/bingo");

const BOARD_SIZE = 4;
const POSITIONS = [...Array.from({ length: BOARD_SIZE }).keys()];
const ROWS = POSITIONS.map((row) =>
  POSITIONS.map((column) => row * BOARD_SIZE + column),
);
const COLUMNS = POSITIONS.map((column) =>
  POSITIONS.map((row) => row * BOARD_SIZE + column),
);
const DIAGONALS = [
  POSITIONS.map((row) => row * BOARD_SIZE + row),
  POSITIONS.map((row) => row * BOARD_SIZE + BOARD_SIZE - 1 - row),
];

export function Bingo({ player }: { player: BingoPlayer }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const category = search.category ?? "casual";
  const difficulty = search.difficulty ?? "easy";

  const select = (next: { category?: Category; difficulty?: Difficulty }) =>
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    });

  return (
    <>
      <div className="w-[80%] flex items-stretch flex-col gap-4">
        <Box className="content:text-center content:text-mc-3 content:flex content:items-center content:justify-center content:gap-4">
          <SkinHead
            uuid={player.uuid}
            className="drop-shadow-mc-4 text-mc-black "
          />
          <MinecraftText>{player.displayName}</MinecraftText>
        </Box>
        <Box className="content:grid content:grid-cols-1 content:lg:grid-cols-3 content:gap-4 content:lg:gap-8">
          {CATEGORIES.map((category) => (
            <CategoryOverview
              key={category}
              player={player}
              category={category}
              onSelect={(difficulty) => select({ category, difficulty })}
            />
          ))}
        </Box>
        <Divider variant="black" />
        <div className="grid grid-cols-1 lg:grid-cols-[3fr_2px_2fr] items-center gap-4 **:text-mc-1.5 **:lg:text-mc-2">
          <Tabs tab={category} onTabChange={(category) => select({ category })}>
            {CATEGORIES.map((category) => (
              <Tab key={category} tab={category}>
                {FormattedCategories[category]}
              </Tab>
            ))}
          </Tabs>
          <Divider
            orientation="vertical"
            className="h-[32px] hidden lg:block opacity-15"
          />
          <Tabs
            tab={difficulty}
            onTabChange={(difficulty) => select({ difficulty })}
          >
            {DIFFICULTIES.map((difficulty) => (
              <Tab
                key={difficulty}
                tab={difficulty}
                className={DIFFICULTY_COLORS[difficulty].tab}
              >
                {prettify(difficulty)}
              </Tab>
            ))}
          </Tabs>
        </div>
      </div>
      <div className="flex flex-col justify-evenly w-full">
        <BingoBoard
          player={player}
          category={category}
          difficulty={difficulty}
        />
      </div>
    </>
  );
}

function getCompletionColor(completion: number, total: number) {
  if (completion === 0) return "text-mc-red";
  if (completion === total) return "text-mc-green font-bold";
  return "text-mc-yellow";
}

function getProgressColor(finished: number, complete: boolean) {
  if (complete) return "text-mc-green";
  if (finished > 0) return "text-mc-yellow";
  return "text-mc-red";
}

interface CategoryOverviewProps {
  player: BingoPlayer;
  category: Category;
  onSelect: (difficulty: Difficulty) => void;
}

function CategoryOverview({
  player,
  category,
  onSelect,
}: CategoryOverviewProps) {
  return (
    <div className="flex flex-col justify-center gap-1 lg:gap-3 text-center text-mc-1.5 lg:text-mc-2">
      <div className="flex gap-2 items-center justify-center">
        <img
          src={CATEGORY_ICONS[category]}
          width={32}
          height={32}
          alt=""
          style={{ imageRendering: "pixelated" }}
          className="w-6 h-6 lg:w-8 lg:h-8"
        />
        <p className="font-bold text-mc-yellow">
          {FormattedCategories[category]} Bingo Cards
        </p>
      </div>
      <div className="flex flex-col justify-center items-center gap-1">
        {DIFFICULTIES.map((difficulty) => {
          const { tasks } = boards[difficulty][category];
          const bingo: BingoStats = player.bingo[difficulty][category];
          const completion = tasks.filter(
            (task) => bingo[task.field] >= task.progress,
          ).length;

          return (
            <button
              key={difficulty}
              type="button"
              className="text-mc-gray cursor-pointer w-fit"
              onClick={() => onSelect(difficulty)}
            >
              <span className={DIFFICULTY_COLORS[difficulty].text}>
                {prettify(difficulty)}
              </span>
              :{" "}
              <span className={getCompletionColor(completion, tasks.length)}>
                {completion}
              </span>
              <span className="text-mc-gray">/{tasks.length}</span> completed
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BingoBoard({
  player,
  category,
  difficulty,
}: {
  player: BingoPlayer;
  category: Category;
  difficulty: Difficulty;
}) {
  const board = boards[difficulty][category];
  const bingo: BingoStats = player.bingo[difficulty][category];

  const completed = board.tasks.map(
    (task) => bingo[task.field] >= task.progress,
  );
  const isLineComplete = (line: number[]) =>
    line.every((index) => completed[index]);

  return (
    <div className="overflow-x-auto grid grid-cols-[repeat(6,1fr)] grid-rows-6 gap-2 **:text-mc-1.25 md:**:text-mc-1.5 leading-4">
      <RewardCard
        key={`${difficulty}-${category}-diagonal-0`}
        reward={board.diagonalRewards[0]}
        completed={isLineComplete(DIAGONALS[0])}
      />
      {board.columnRewards.map((reward, column) => (
        <RewardCard
          key={`${difficulty}-${category}-${reward.name}`}
          reward={reward}
          completed={isLineComplete(COLUMNS[column])}
        />
      ))}
      <RewardCard
        key={`${difficulty}-${category}-diagonal-1`}
        reward={board.diagonalRewards[1]}
        completed={isLineComplete(DIAGONALS[1])}
      />
      <div className="row-start-2 col-start-2 grid grid-cols-subgrid grid-rows-subgrid row-span-4 col-span-4">
        {board.tasks.map((task, index) => (
          <TaskCard
            key={`${difficulty}-${category}-${String(task.field)}`}
            task={task}
            finished={bingo[task.field]}
            complete={completed[index]}
          />
        ))}
      </div>
      {board.rowRewards.map((reward, row) => (
        <RewardCard
          key={`${difficulty}-${category}-${reward.name}`}
          className="col-start-6"
          reward={reward}
          completed={isLineComplete(ROWS[row])}
        />
      ))}
      <RewardCard
        key={`${difficulty}-${category}-blackout`}
        className="col-start-6"
        reward={board.blackoutReward}
        variant="blackout"
        completed={completed.every(Boolean)}
      />
    </div>
  );
}

function RewardCard({
  className = "",
  variant = "regular",
  completed,
  reward,
  ...props
}: {
  reward: Reward;
  variant?: "blackout" | "regular";
  completed: boolean;
} & Omit<ComponentProps<typeof Box>, "variant">) {
  return (
    <Box
      {...props}
      className={`min-w-50 grow content:flex content:flex-col content:gap-2 content:text-center ${className}`}
      variant={completed ? "pink" : "default"}
    >
      <p
        className={cn(
          "font-bold text-mc-pink",
          variant === "blackout" && "text-mc-dark-purple",
        )}
      >
        {reward.name} Reward
      </p>
      {typeof reward.description === "string" ? (
        <MinecraftText>{reward.description}</MinecraftText>
      ) : (
        <div className="flex flex-col gap-0.5">
          {reward.description.map((part) => (
            <MinecraftText key={part}>{part}</MinecraftText>
          ))}
        </div>
      )}
    </Box>
  );
}

function TaskCard({
  task,
  finished,
  complete,
}: {
  task: TaskInfo;
  finished: number;
  complete: boolean;
}) {
  return (
    <Box
      className="grow min-w-50 content:flex content:flex-col content:justify-between content:gap-2 content:text-center"
      variant={complete ? "green" : "red"}
    >
      <div className="flex flex-col gap-2">
        <div className={complete ? "first:text-mc-green" : "first:text-mc-red"}>
          <p className="font-bold text-center">{task.name}</p>
          <p className="text-mc-dark-gray text-center">{task.game} Task</p>
        </div>
        <p>{task.description}</p>
      </div>
      <p className="text-mc-gray">
        Progress:{" "}
        <span className={getProgressColor(finished, complete)}>{finished}</span>
        <span className={complete ? "text-mc-green" : "text-mc-gray"}>/</span>
        <span className={complete ? "text-mc-green" : "text-mc-gray"}>
          {task.progress}
        </span>
      </p>
    </Box>
  );
}
