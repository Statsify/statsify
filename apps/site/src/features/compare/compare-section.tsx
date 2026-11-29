/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, CELL, HEADING_BOX, StatBox } from "~/components/ui/box";
import { Difference } from "~/components/ui/stat";
import { Hint } from "~/components/ui/hint";
import { cn } from "~/lib/util";
import { getColorStyle } from "~/components/ui/minecraft-text";
import { StatValue, useStatLabel } from "~/features/game/stat-panel";
import { type CSSProperties, type ReactNode, createContext, use } from "react";
import type { StatCell } from "@statsify/contract";

export type Pair = { a: StatCell; b: StatCell };
export type Sides = [ReactNode, ReactNode];
export const CompareSide = createContext<0 | 1>(0);

// The subgrid keeps the two sides aligned even when one stat wraps.
const SIDE_GRID = cn(
  "grid grid-cols-1 grid-rows-subgrid row-span-(--rows)",
  "md:grid-cols-[repeat(var(--cols-md),minmax(0,1fr))] md:row-span-(--rows-md)",
  "lg:grid-cols-[repeat(var(--cols-lg),minmax(0,1fr))] lg:row-span-(--rows-lg)",
  BOX_GAP,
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

export function CompareSides({
  title,
  count,
  sides,
  children,
}: {
  title?: ReactNode;
  count: number;
  sides: Sides;
  children: ReactNode;
}) {
  const grid = getSideGrid(count);

  return (
    <section className={cn("flex flex-col", BOX_GAP)}>
      {title && (
        <Box className={HEADING_BOX}>
          <h2 className="mc-crisp text-mc-1.5 font-bold">{title}</h2>
        </Box>
      )}
      <div className={cn("grid grid-cols-2", BOX_GAP)}>
        {sides.map((side, index) => (
          <div key={index} className={SIDE_GRID} style={grid}>
            <Box
              className={cn(CELL, "col-span-full content:gap-2 content:px-2")}
            >
              {side}
            </Box>
            <CompareSide value={index === 0 ? 0 : 1}>{children}</CompareSide>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CompareSection({
  title,
  pairs,
  sides,
}: {
  title?: ReactNode;
  pairs: Pair[];
  sides: Sides;
}) {
  return (
    <CompareSides title={title} count={pairs.length} sides={sides}>
      <PairStats pairs={pairs} />
    </CompareSides>
  );
}

function PairStats({ pairs }: { pairs: Pair[] }) {
  const side = use(CompareSide);
  return pairs.map(({ a, b }) => {
    const [cell, other] = side === 0 ? [a, b] : [b, a];
    return <CompareStat key={cell.key} cell={cell} other={other} />;
  });
}

export function CompareStat({
  cell,
  other,
}: {
  cell: StatCell;
  other: StatCell;
}) {
  const label = useStatLabel(cell);
  const { className, style } = getColorStyle(cell.color);
  const cellValue = cell.value;
  const otherValue = other.value;
  const comparable =
    typeof cellValue === "number" &&
    typeof otherValue === "number" &&
    !cell.hidden &&
    !other.hidden;
  const difference = comparable ? cellValue - otherValue : 0;

  return (
    <StatBox>
      <div className="flex min-w-0 grow flex-col items-center justify-end gap-1 text-center">
        <dt
          className={cn(
            "mc-crisp max-w-full text-mc-1.5 text-balance wrap-break-word",
            className,
          )}
          style={style}
        >
          <Hint full={label.full}>{label.node}</Hint>
        </dt>
        <dd className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2 text-mc-1.5 lg:text-mc-2">
          <span
            className={cn(
              "min-w-0 wrap-break-word",
              (cell.hidden || cell.of === undefined) && "mc-crisp",
            )}
          >
            <StatValue cell={cell} />
          </span>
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
