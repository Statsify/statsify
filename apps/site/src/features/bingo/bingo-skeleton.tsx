/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CATEGORIES,
  CATEGORY_ICONS,
  DIFFICULTIES,
  DIFFICULTY_COLORS,
  FormattedCategories,
} from "./board-search";
import { Divider } from "~/components/ui/divider";
import { SkeletonBox } from "~/components/ui/skeleton-box";
import { SkeletonTab } from "~/components/ui/tabs";
import { prettify } from "@statsify/util/util";
import type { Category } from "./boards";

const SKELETON_TABS =
  "grid auto-cols-[1fr] grid-flow-col gap-4 items-center justify-center text-center";

const CELLS = [...Array.from({ length: 36 }).keys()].map((index) => {
  const [row, column] = [Math.floor(index / 6), index % 6];
  const isReward = row === 0 || column === 5;
  const isTask = row <= 4 && column >= 1;
  return { index, filled: isReward || isTask };
});

// The board's text here would pull the six boards into the route's chunk.
export function BingoSkeleton() {
  return (
    <>
      <div className="w-[80%] flex items-stretch flex-col gap-4">
        <SkeletonBox>
          <div className="w-8 h-8" />
        </SkeletonBox>
        <SkeletonBox className="content:grid content:grid-cols-1 content:lg:grid-cols-3 content:gap-4 content:lg:gap-8">
          {CATEGORIES.map((category) => (
            <SkeletonCategoryOverview key={category} category={category} />
          ))}
        </SkeletonBox>
        <Divider variant="black" />
        <div className="grid grid-cols-1 lg:grid-cols-[3fr_2px_2fr] items-center gap-4 **:text-mc-1.5 **:lg:text-mc-2">
          <div className={SKELETON_TABS}>
            {CATEGORIES.map((category) => (
              <SkeletonTab key={category}>
                {FormattedCategories[category]}
              </SkeletonTab>
            ))}
          </div>
          <Divider
            orientation="vertical"
            className="h-[32px] hidden lg:block opacity-15"
          />
          <div className={SKELETON_TABS}>
            {DIFFICULTIES.map((difficulty) => (
              <SkeletonTab
                key={difficulty}
                className={DIFFICULTY_COLORS[difficulty].tab}
              >
                {prettify(difficulty)}
              </SkeletonTab>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col justify-evenly w-full">
        <div className="overflow-x-auto grid grid-cols-[repeat(6,1fr)] grid-rows-6 gap-2">
          {CELLS.map(({ index, filled }) =>
            filled ? (
              <SkeletonBox key={index} className="min-w-50">
                <div className="h-36" />
              </SkeletonBox>
            ) : (
              <div key={index} />
            ),
          )}
        </div>
      </div>
    </>
  );
}

function SkeletonCategoryOverview({ category }: { category: Category }) {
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
      <div className="flex flex-col justify-center gap-1">
        {DIFFICULTIES.map((difficulty) => (
          <p key={difficulty} className="text-mc-gray">
            <span className={DIFFICULTY_COLORS[difficulty].text}>
              {prettify(difficulty)}
            </span>
            : <span>0</span>
            <span className="text-mc-gray">/16</span> completed
          </p>
        ))}
      </div>
    </div>
  );
}
