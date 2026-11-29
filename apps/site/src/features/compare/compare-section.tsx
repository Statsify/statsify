/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license
 * found in the LICENSE file in the root directory of this source tree.
 * https://github.com/statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, CELL, HEADING_BOX, StatBox } from "~/components/ui/box";
import { Difference } from "~/components/ui/stat";
import { Hint } from "~/components/ui/hint";
import { cn } from "~/lib/util";
import { colorOf } from "~/components/ui/minecraft-text";
import { useStatLabel, useStatValue } from "~/features/game/stat-panel";
import type { CSSProperties, ReactNode } from "react";
import type { Pair } from "./compare-data";
import type { StatCell } from "@statsify/contract";

// The subgrid keeps the two sides aligned even when one stat wraps.
const SIDE_GRID = cn(
  "grid grid-cols-1 grid-rows-subgrid row-span-(--rows)",
  "md:grid-cols-[repeat(var(--cols-md),minmax(0,1fr))] md:row-span-(--rows-md)",
  "lg:grid-cols-[repeat(var(--cols-lg),minmax(0,1fr))] lg:row-span-(--rows-lg)",
  BOX_GAP
);

function getSideGrid(count: number): CSSProperties {
  const half = Math.ceil(count / 2);
  const md = Math.min(half, 2);
  const lg = Math.min(half, 3);
  const getRowCount = (columns: number) => 1 + Math.ceil(count / columns);
  return {
    "--cols-md": md,
    "--cols-lg": lg,
    "--rows": getRowCount(1),
    "--rows-md": getRowCount(md),
    "--rows-lg": getRowCount(lg),
  } as CSSProperties;
}

export function CompareSection({
  title,
  pairs,
  sides,
}: {
  title?: ReactNode;
  pairs: Pair[];
  sides: [ReactNode, ReactNode];
}) {
  const grid = getSideGrid(pairs.length);

  return (
    <section className={cn("flex flex-col", BOX_GAP)}>
      {title && (
        <Box className={HEADING_BOX}>
          <h2 className="text-mc-1.5 font-bold">{title}</h2>
        </Box>
      )}
      <div className={cn("grid grid-cols-2", BOX_GAP)}>
        {sides.map((side, index) => (
          <div key={index} className={SIDE_GRID} style={grid}>
            <Box className={cn(CELL, "col-span-full content:gap-2 content:px-2")}>
              {side}
            </Box>
            {pairs.map(({ a, b }) => {
              const [cell, other] = index === 0 ? [a, b] : [b, a];
              return <CompareStat key={cell.key} cell={cell} other={other} />;
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function CompareStat({ cell, other }: { cell: StatCell; other: StatCell }) {
  const label = useStatLabel(cell);
  const value = useStatValue(cell);
  const { className, style } = colorOf(cell.color);
  const cellValue = cell.value;
  const otherValue = other.value;
  const comparable =
    typeof cellValue === "number" && typeof otherValue === "number" && !cell.hidden && !other.hidden;
  const difference = comparable ? cellValue - otherValue : 0;

  return (
    <StatBox>
      <div className="flex min-w-0 grow flex-col items-center justify-end gap-1 text-center">
        <dt className={cn("max-w-full text-mc-1.5 text-balance wrap-break-word", className)} style={style}>
          <Hint full={label.full}>{label.node}</Hint>
        </dt>
        <dd className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2 text-mc-1.5 lg:text-mc-2">
          <span className="mc-crisp min-w-0 wrap-break-word">{value}</span>
          {difference > 0 && (
            <Difference
              value={difference}
              suffix={cell.suffix}
              className="ms-0 whitespace-nowrap text-mc-gray"
            />
          )}
        </dd>
      </div>
    </StatBox>
  );
}
