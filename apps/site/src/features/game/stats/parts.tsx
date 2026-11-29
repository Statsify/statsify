/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BoxPanels,
  GameStat,
  HeadlinePanels,
  ListLines,
  ListPanel,
  ListStat,
  SelectionStat,
  StatGrid,
  StatGridRow,
} from "~/features/game/game-page";
import {
  Children,
  Fragment,
  type ReactNode,
  createContext,
  isValidElement,
  use,
} from "react";
import type {
  GameContent,
  GameFrame,
  GameStatsPage,
  Heading,
} from "~/features/game/game-data";
import { type LevelProgression, toFinite } from "@statsify/util/util";
import type { StatCell } from "@statsify/contract";

type Leaf = number | string;

export type StatPath<T> = {
  [K in keyof T & string]: NonNullable<T[K]> extends Leaf
    ? K
    : NonNullable<T[K]> extends object
      ? `${K}.${StatPath<NonNullable<T[K]>>}`
      : never;
}[keyof T & string];

type ValueAt<T, P extends string> = P extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? ValueAt<NonNullable<T[K]>, Rest>
    : never
  : P extends keyof T
    ? NonNullable<T[P]>
    : never;

interface StatRead<G, P extends string = StatPath<G>> {
  path: P;
  label?: string;
  name?(stats: G): string;
  of?: StatPath<G>;
  suffix?: string;
  format?(value: ValueAt<G, P>): string;
  // A 0 means never set, which ranks on no leaderboard.
  unset?: boolean;
  hidden?(stats: G): boolean;
}

interface StatProps<G, P extends string> extends StatRead<G, P> {
  color: string | ((value: number) => string);
  short?: string;
  shown?(stats: G): boolean;
}

interface AnyRead {
  path: string;
  label?: string;
  name?(stats: object): string;
  of?: string;
  suffix?: string;
  format?(value: Leaf): string;
  unset?: boolean;
  hidden?(stats: object): boolean;
}

interface AnyStat extends AnyRead {
  color: string | ((value: number) => string);
  short?: string;
  shown?(stats: object): boolean;
}

export interface LevelText {
  key: string;
  label?: string;
  current: string;
  natural: string;
  next: string;
  progression: LevelProgression;
  progress?: string;
}

export interface StatsGame<G, M extends string> {
  Overview(props: { mode: M }): ReactNode;
  Page(props: { mode: M; submode: string | null }): ReactNode;
  heading?(page: GameFrame): Partial<Heading>;
  level(stats: G, mode: M): LevelText | null;
}

type SharedContent = Omit<GameContent, "ranked"> & {
  ranked: Set<string>;
};

export type StatsPage = GameStatsPage & SharedContent;

export const shareContent = (content: GameContent): SharedContent => ({
  ...content,
  ranked: new Set(content.ranked),
});

export const StatsContext = createContext<StatsPage | null>(null);

function usePage(): StatsPage {
  const page = use(StatsContext);
  if (!page) throw new Error("A game's stats parts need a StatsContext");
  return page;
}

export const readStat = (stats: object, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) => (value as Record<string, unknown> | undefined)?.[key],
      stats,
    );

function readValue(stat: AnyRead, stats: object) {
  const stored = readStat(stats, stat.path);
  return typeof stored === "number" ? toFinite(stored) : stored;
}

function formatValue(stat: AnyRead, raw: unknown): Leaf {
  if (stat.format) return stat.format(raw as Leaf);
  return typeof raw === "string" ? raw : Number(raw ?? 0);
}

type ValueOptions = { selection?: boolean };

function getStatValue(
  stat: AnyRead,
  page: StatsPage,
  { selection = false }: ValueOptions = {},
): Omit<StatCell, "key" | "color"> {
  const { stats } = page;
  const raw = readValue(stat, stats);
  const hidden = stat.hidden?.(stats) ?? false;
  const unset = stat.unset === true && !raw;
  const ranked = !selection && !hidden && !unset && page.ranked.has(stat.path);
  const name =
    stat.name?.(stats) ??
    (stat.label === undefined ? page.names[stat.path] : undefined);
  const of =
    stat.of === undefined
      ? undefined
      : toFinite(Number(readStat(stats, stat.of) ?? 0));

  return {
    label:
      stat.label ?? `stats.${stat.path.slice(stat.path.lastIndexOf(".") + 1)}`,
    ...(name !== undefined && { name }),
    value: formatValue(stat, raw),
    ...(hidden && { hidden }),
    ...(stat.suffix && !hidden && { suffix: stat.suffix }),
    ...(of !== undefined && { of }),
    leaderboard: ranked ? `stats.${page.game.key}.${stat.path}` : null,
  };
}

function getCell(
  stat: AnyStat,
  page: StatsPage,
  options: ValueOptions = {},
): StatCell {
  const value = Number(readValue(stat, page.stats));

  return {
    key: stat.path,
    ...getStatValue(stat, page, options),
    ...(stat.short && { short: stat.short }),
    color: typeof stat.color === "function" ? stat.color(value) : stat.color,
    ...(options.selection && { inline: true }),
  };
}

const isShown = (stat: AnyStat, page: StatsPage) =>
  !stat.shown || stat.shown(page.stats);

export function useStats<G>(): G {
  return usePage().stats as G;
}

export function useStatList<G>(name: string): StatPath<G>[] {
  const list = usePage().lists[name];
  if (!list) throw new Error(`content.game sent no ${name} list`);
  return list as StatPath<G>[];
}

export const doneColor = (value: number) => (value > 0 ? "§a" : "§c");

function Stat(stat: AnyStat) {
  const page = usePage();
  if (!isShown(stat, page)) return null;
  return <GameStat cell={getCell(stat, page)} username={page.username} />;
}

function Selection(props: AnyStat) {
  const page = usePage();
  return <SelectionStat cell={getCell(props, page, { selection: true })} />;
}

const PlainLines = createContext(false);

function StatLine(props: AnyStat) {
  const page = usePage();
  const plain = use(PlainLines);
  return (
    <ListStat
      cell={getCell(props, page)}
      username={page.username}
      plain={plain}
    />
  );
}

type GamePart<G> = <P extends StatPath<G> & string>(
  props: StatProps<G, P>,
) => ReactNode;

// Each game's copy of the parts checks its paths against its own stats.
export const partsFor = <G extends object>() =>
  ({ Stat, Selection, StatLine }) as unknown as {
    Stat: GamePart<G>;
    Selection: GamePart<G>;
    StatLine: GamePart<G>;
  };

type Parent = { children?: ReactNode };

// A table lays out its rows by the stats they show, so a table holds only
// rows, stats and selections, which it can count.
function countStats(children: ReactNode, page: StatsPage): number {
  let count = 0;

  Children.forEach(children, (child) => {
    if (!isValidElement<Parent>(child)) return;
    if (child.type === Stat)
      count += isShown(child.props as AnyStat, page) ? 1 : 0;
    else if (child.type === StatRow || child.type === Fragment)
      count += countStats(child.props.children, page);
    else if (child.type !== Selections)
      throw new Error("A stats table holds only rows, stats and selections");
  });

  return count;
}

function measureRows(children: ReactNode, page: StatsPage) {
  const rows = Children.toArray(children).filter((row) =>
    isValidElement<Parent>(row),
  );
  const counts = rows.map((row) =>
    row.type === StatRow ? countStats(row.props.children, page) : 0,
  );

  return {
    widest: Math.max(0, ...counts),
    shown:
      counts.some((count) => count > 0) ||
      rows.some((row) => row.type === Selections),
  };
}

// A game's own component in an aside counts as shown: only the tables given
// here can be counted.
function asideShown(aside: ReactNode, page: StatsPage): boolean {
  return Children.toArray(aside).some((child) => {
    if (!isValidElement<Parent>(child)) return false;
    if (child.type === Fragment) return asideShown(child.props.children, page);
    if (child.type !== StatTable) return true;
    return measureRows(child.props.children, page).shown;
  });
}

export function StatRow({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  const page = usePage();
  if (countStats(children, page) === 0) return null;
  return <StatGridRow title={title}>{children}</StatGridRow>;
}

export function Selections({ children }: { children: ReactNode }) {
  return <StatGridRow selections>{children}</StatGridRow>;
}

interface TableHeading {
  title?: string;
  name?: string;
  color?: string;
}

function TableGrid({
  heading,
  headline = false,
  overview = false,
  children,
}: {
  heading: TableHeading;
  headline?: boolean;
  overview?: boolean;
  children: ReactNode;
}) {
  const { widest, shown } = measureRows(children, usePage());
  if (!shown) return null;

  return (
    <StatGrid
      heading={{ ...heading, title: heading.title ?? null }}
      widest={widest}
      headline={headline}
      overview={overview}
    >
      {children}
    </StatGrid>
  );
}

export function Sidebar({ children }: { children: ReactNode }) {
  return (
    <TableGrid heading={{}} overview>
      <StatRow>{children}</StatRow>
    </TableGrid>
  );
}

export function StatTable({
  children,
  ...heading
}: TableHeading & { children: ReactNode }) {
  return <TableGrid heading={heading}>{children}</TableGrid>;
}

export function MainTable({
  aside,
  children,
  ...heading
}: TableHeading & { aside?: ReactNode; children: ReactNode }) {
  const page = usePage();

  return (
    <HeadlinePanels aside={asideShown(aside, page) && aside}>
      <TableGrid heading={heading} headline>
        {children}
      </TableGrid>
    </HeadlinePanels>
  );
}

export function SubTables({ children }: { children: ReactNode }) {
  return <BoxPanels>{children}</BoxPanels>;
}

export function StatList({
  title,
  plain = false,
  children,
}: {
  title?: string;
  plain?: boolean;
  children: ReactNode;
}) {
  if (Children.toArray(children).length === 0) return null;

  return (
    <ListPanel heading={title === undefined ? undefined : { title }}>
      <PlainLines value={plain}>
        <ListLines>{children}</ListLines>
      </PlainLines>
    </ListPanel>
  );
}
