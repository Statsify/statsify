/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BOX_GAP,
  BOX_RING,
  Box,
  CELL,
  HEADING_BOX,
  StatBox,
} from "~/components/ui/box";
import { Check } from "~/components/icons/check";
import { Chevron } from "~/components/icons/chevron";
import { Cross } from "~/components/icons/cross";
import { removeFormatting } from "@statsify/util/util";
import {
  Children,
  type ReactNode,
  createContext,
  isValidElement,
  use,
} from "react";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { Hint, Spoken } from "~/components/ui/hint";
import {
  Hidden,
  InlineStat,
  LeaderboardLink,
  StatCell,
  StatNumber,
  glossaryKey,
  useStatName,
} from "~/components/ui/stat";
import { MinecraftText, getColorStyle } from "~/components/ui/minecraft-text";
import { StatInfo } from "./stat-info";
import { cn } from "~/lib/util";
import { LABEL_NAMESPACES } from "~/i18n/i18n";
import { useExactNumber, useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";
import type { StatCell as Stat, StatSection } from "@statsify/contract";

const ROW = cn(
  "contents max-sm:[&>:first-child]:col-start-1 sm:col-span-full sm:grid",
  BOX_GAP,
);

// A longer row wraps evenly, six as 3 + 3 and seven as 4 + 3.
const ROW_COLUMNS = [
  "sm:grid-cols-1",
  "sm:grid-cols-snap-fill-2",
  "sm:grid-cols-snap-fill-3",
  "sm:grid-cols-snap-fill-4",
  "sm:grid-cols-snap-fill-5",
];

const rowColumns = (count: number) =>
  ROW_COLUMNS[Math.ceil(count / Math.ceil(count / ROW_COLUMNS.length)) - 1];

const ODD_LAST = "max-sm:[&>:last-child:nth-child(odd)]:col-span-2";

// A phone keeps a headline's rows of three in three columns, as the card does.
const phoneColumns = (widest: number, headline: boolean) => {
  if (headline && widest === 3)
    return { columns: "grid-cols-snap-3", pairs: false };
  if (widest <= 1) return { columns: "grid-cols-1", pairs: false };
  return { columns: "grid-cols-snap-2", pairs: widest >= 3 };
};

const widestRow = (rows: Stat[][]) =>
  Math.max(
    0,
    ...rows
      .filter((row) => !row.every((cell) => cell.inline))
      .map((row) => row.length),
  );

type Heading = Pick<StatSection, "title" | "name" | "color">;

export function SectionTitle({ section }: { section: Heading }) {
  const { t } = useTranslation();
  if (section.name) return <MinecraftText>{section.name}</MinecraftText>;
  if (section.title === null) return null;
  const { className, style } = getColorStyle(section.color ?? "§f");
  return (
    <span className={className} style={style}>
      {t(section.title, { ns: LABEL_NAMESPACES })}
    </span>
  );
}

function PanelHeading({ section }: { section: Heading }) {
  return (
    <h2 className="mc-crisp text-mc-1.5 font-bold">
      <SectionTitle section={section} />
    </h2>
  );
}

const ROW_HEADING_BOX = cn(HEADING_BOX, "content:py-3");

const UnderHeading = createContext(false);
const PairedCells = createContext(false);

// GameShell places the game-wide stats by whether the page has a level.
export const OverviewPlace = createContext<string | undefined>(undefined);

// With no tables beside it, the headline spans the row from `lg` up.
export const HeadlineAlone = createContext(false);

const hasHeading = (heading?: Heading): heading is Heading =>
  heading !== undefined && (heading.title !== null || Boolean(heading.name));

// One grid for the whole panel, so a phone lines up its rows' cells.
export function StatGrid({
  heading,
  widest,
  headline = false,
  overview = false,
  children,
}: {
  heading?: Heading;
  widest: number;
  headline?: boolean;
  overview?: boolean;
  children: ReactNode;
}) {
  const layout = phoneColumns(widest, headline);
  const alone = use(HeadlineAlone);
  const place = use(OverviewPlace);
  const titled = hasHeading(heading);

  return (
    <div
      className={cn(
        "grid",
        BOX_GAP,
        layout.columns,
        headline && alone && "lg:col-span-2",
        overview && place,
      )}
    >
      {titled && (
        <Box className={HEADING_BOX}>
          <PanelHeading section={heading} />
        </Box>
      )}
      <UnderHeading value={titled}>
        <PairedCells value={layout.pairs}>{children}</PairedCells>
      </UnderHeading>
    </div>
  );
}

export function StatGridRow({
  title,
  count = 0,
  selections = false,
  children,
}: {
  title?: string | null;
  count?: number;
  selections?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  // A row's heading sits under the panel's, or takes its level where the panel
  // has none (the headline table).
  const RowHeading = use(UnderHeading) ? "h3" : "h2";
  const pairs = use(PairedCells);

  return (
    <>
      {/* A row under a heading (Final, Normal) whose cells drop the word it
          says. */}
      {title && (
        <Box className={ROW_HEADING_BOX}>
          <RowHeading className="mc-crisp text-mc-2">{t(title)}</RowHeading>
        </Box>
      )}
      {selections ? (
        <Box
          className={cn(
            CELL,
            "col-span-full content:justify-start content:py-2",
          )}
        >
          <dl className="flex flex-col gap-2">{children}</dl>
        </Box>
      ) : (
        <div className={cn(ROW, rowColumns(count), pairs && ODD_LAST)}>
          {children}
        </div>
      )}
    </>
  );
}

// Paired lines take narrower sides on a phone, which "Floating Islands 10.008s"
// needs at 375.
export function ListLines({
  pairs = false,
  children,
}: {
  pairs?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        pairs ? "grid-cols-2" : "grid-cols-1",
        BOX_GAP,
      )}
    >
      {Children.toArray(children).map((line, index) => (
        <Box
          key={isValidElement(line) ? line.key : index}
          className={cn(CELL, "content:py-1.5", pairs && "max-sm:content:px-2")}
        >
          <dl className="min-w-0 grow">{line}</dl>
        </Box>
      ))}
    </div>
  );
}

export function ListPanel({
  heading,
  children,
}: {
  heading?: Heading;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col", BOX_GAP)}>
      {hasHeading(heading) && (
        <Box className={HEADING_BOX}>
          <PanelHeading section={heading} />
        </Box>
      )}
      {children}
    </div>
  );
}

export function ListRowName({ name }: { name: string }) {
  return (
    <Box className={ROW_HEADING_BOX}>
      <h3 className="mc-crisp text-mc-2">
        <MinecraftText>{name}</MinecraftText>
      </h3>
    </Box>
  );
}

export function FoldedList({
  heading,
  shown,
  total,
  filtering,
  children,
}: {
  heading: Heading;
  shown: number;
  total: number;
  filtering: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  return (
    <details open={filtering} className="group">
      <Box
        as="summary"
        className={cn(
          CELL,
          BOX_RING,
          "cursor-pointer list-none content:justify-start content:gap-2 [&::-webkit-details-marker]:hidden",
        )}
      >
        <Chevron className="size-6 shrink-0 text-mc-gray transition-transform group-open:rotate-90" />
        <PanelHeading section={heading} />
        <span className="mc-crisp text-mc-1.5 text-mc-gray">
          (
          {filtering
            ? t("filter.count", { shown: n(shown), total: n(total) })
            : n(total)}
          )
        </span>
      </Box>
      <div className="pt-1">{children}</div>
    </details>
  );
}

export function StatPanel({
  section,
  username,
  headline = false,
}: {
  section: StatSection;
  username: string;
  headline?: boolean;
}) {
  return (
    <StatGrid
      heading={section}
      widest={widestRow(section.rows)}
      headline={headline}
    >
      {section.rows.map((row, index) => {
        const selections = row.every((cell) => cell.inline);
        return (
          <StatGridRow
            key={index}
            title={section.rowTitles?.[index]}
            count={row.length}
            selections={selections}
          >
            {row.map((cell) =>
              selections ? (
                <SelectionStat key={cell.key} cell={cell} />
              ) : (
                <GameStat key={cell.key} cell={cell} username={username} />
              ),
            )}
          </StatGridRow>
        );
      })}
    </StatGrid>
  );
}

export function useStatLabel(cell: Stat): {
  text: string;
  full?: string;
  node: ReactNode;
} {
  const text = useLabelText()(cell);
  const full = useStatName()(cell.label);
  if (cell.name === undefined) return { text, full, node: text };

  return {
    text,
    node: <MinecraftText>{`${cell.color}${cell.name}`}</MinecraftText>,
  };
}

export function useLabelText(): (cell: Stat) => string {
  const { t } = useTranslation();
  return (cell) =>
    cell.name === undefined
      ? t(cell.label, { ns: LABEL_NAMESPACES, ...cell.params })
      : removeFormatting(cell.name);
}

export function StatValue({
  cell,
  linked = false,
}: {
  cell: Stat;
  linked?: boolean;
}) {
  if (cell.hidden) return <Hidden />;
  // Text the API formatted takes the stat's color, unless it brings its own (a
  // level, a §7 N/A).
  const value =
    typeof cell.value === "number" ? (
      <>
        <StatNumber value={cell.value} trim={cell.trim} linked={linked} />
        {cell.suffix ?? ""}
      </>
    ) : (
      <MinecraftText>{`${cell.color}${cell.value}`}</MinecraftText>
    );

  if (cell.of === undefined) return value;

  return (
    <>
      {value}
      <span className="mc-crisp text-mc-1 text-mc-gray">
        /<StatNumber value={cell.of} trim={cell.trim} linked={linked} />
      </span>
    </>
  );
}

// A capped stat's cap (`12/25`) is at the label's size, so the pair fits a
// phone's cell.
export function GameStat({ cell, username }: { cell: Stat; username: string }) {
  const { t } = useTranslation();
  const exact = useExactNumber();
  const label = useStatLabel(cell);
  const value = <StatValue cell={cell} linked={cell.leaderboard !== null} />;
  const { className, style } = getColorStyle(cell.color);
  // The link keeps the whole name under the row's short label.
  const shown = cell.short
    ? t(cell.short, { ns: LABEL_NAMESPACES })
    : label.node;
  // Explained in place: an abbreviation, and a stat that means something else
  // in this game.
  const glossary =
    cell.glossary ??
    (label.full === undefined ? undefined : glossaryKey(cell.label));

  return (
    <StatBox>
      <StatCell
        label={
          cell.leaderboard ? (
            <Spoken full={label.full}>{shown}</Spoken>
          ) : (
            <Hint full={label.full}>{shown}</Hint>
          )
        }
        info={glossary && <StatInfo glossary={glossary} label={label.text} />}
        crispValue={!cell.leaderboard && (cell.hidden || cell.of === undefined)}
        value={
          cell.leaderboard ? (
            <LeaderboardLink
              field={cell.leaderboard}
              username={username}
              stat={label.text}
              full={label.full}
              crispValue={cell.hidden || cell.of === undefined}
              exact={
                typeof cell.value === "number" ? exact(cell.value) : undefined
              }
            >
              {value}
            </LeaderboardLink>
          ) : (
            value
          )
        }
        color={className}
        style={style}
        className="relative grow"
      />
    </StatBox>
  );
}

export function ListStat({
  cell,
  username,
  plain = false,
  ticks = false,
}: {
  cell: Stat;
  username: string;
  plain?: boolean;
  ticks?: boolean;
}) {
  const exact = useExactNumber();
  const label = useStatLabel(cell);
  const value = ticks ? (
    <Tick done={Number(cell.value) > 0} />
  ) : (
    <StatValue cell={cell} linked={cell.leaderboard !== null} />
  );
  const { className, style } = getColorStyle(cell.color);

  return (
    // 32 px tall in its box's 6 px sides, so the link's area (6 px past it) and
    // its ring end at the box's edge.
    <div
      className={cn(
        "relative flex min-h-8 min-w-0 items-center gap-2 text-mc-1",
        className,
      )}
      style={style}
    >
      {/* The icon inside the term, since a <dl>'s rows hold only terms and
          values. */}
      <dt
        className={cn(
          "flex min-w-0 grow items-center gap-2",
          !plain && "font-bold",
        )}
      >
        {cell.icon && hasGameIcon(cell.icon) && (
          <span aria-hidden className="size-8 shrink-0">
            <GameIcon game={cell.icon} />
          </span>
        )}
        <span className="mc-crisp min-w-0 truncate">
          {cell.leaderboard ? (
            <Spoken full={label.full}>{label.node}</Spoken>
          ) : (
            <Hint full={label.full}>{label.node}</Hint>
          )}
        </span>
      </dt>
      <dd
        className={cn(
          "shrink-0",
          !ticks &&
            !cell.leaderboard &&
            (cell.hidden || cell.of === undefined) &&
            "mc-crisp",
        )}
      >
        {cell.leaderboard ? (
          <LeaderboardLink
            field={cell.leaderboard}
            username={username}
            stat={label.text}
            full={label.full}
            crispValue={!ticks && (cell.hidden || cell.of === undefined)}
            exact={
              !ticks && typeof cell.value === "number"
                ? exact(cell.value)
                : undefined
            }
          >
            {value}
          </LeaderboardLink>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function Tick({ done }: { done: boolean }) {
  const { t } = useTranslation();
  const Icon = done ? Check : Cross;

  return (
    <>
      <Icon className="block size-6" />
      <span className="sr-only">{t(done ? "game.done" : "game.notDone")}</span>
    </>
  );
}

export function SelectionStat({ cell }: { cell: Stat }) {
  const label = useStatLabel(cell);
  const { className, style } = getColorStyle(cell.color);
  return (
    <InlineStat
      label={<Hint full={label.full}>{label.text}</Hint>}
      value={<StatValue cell={cell} />}
      crispValue={cell.hidden || cell.of === undefined}
      color={className}
      style={style}
    />
  );
}
