/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BoxPanels,
  HeadlinePanels,
  type Level,
  NoStatMatches,
} from "~/features/game/game-page";
import {
  Children,
  Fragment,
  type ReactElement,
  type ReactNode,
  createContext,
  isValidElement,
  use,
  useState,
} from "react";
import { FilterBox, wordMatcher } from "~/components/filter-box";
import {
  CompareSide,
  CompareSides,
  CompareStat,
} from "~/features/compare/compare-section";
import { PlayerRowName } from "~/features/compare/compare-page";
import type {
  GameContent,
  GameFrame,
  GameStatsPage,
  Heading,
} from "~/features/game/game-data";
import {
  type LevelProgression,
  arrayGroup,
  toFinite,
} from "@statsify/util/util";
import type { StatCell } from "@statsify/contract";
import {
  FoldedList,
  GameStat,
  ListLines,
  ListPanel,
  ListRowName,
  ListStat,
  SectionTitle,
  SelectionStat,
  StatGrid,
  StatGridRow,
  useLabelText,
} from "~/features/game/stat-panel";
import { BOX_GAP, Box } from "~/components/ui/box";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { cn } from "~/lib/util";
import { minigameXpBar } from "~/components/ui/progression";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";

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
  params?: Record<string, string>;
  name?: string;
  of?: StatPath<G> | number;
  ofInSession?: true;
  suffix?: string;
  format?(value: ValueAt<G, P>): string;
  // The shown value, where more than the stat makes it (a kit's prestige).
  text?(stats: G): string;
  // A 0 means never set, which ranks on no leaderboard.
  unset?: boolean;
  hidden?(stats: G): boolean;
  glossary?: string;
  trim?: boolean;
}

interface StatProps<G, P extends string> extends StatRead<G, P> {
  color: string | ((value: number, stats: G) => string);
  short?: string;
  icon?: string;
  shown?(stats: G): boolean;
  session?: false;
}

// A value the schema stores nowhere, worked out from those it does.
interface ComputedProps<G> {
  label: string;
  value(stats: G): number;
  color: string;
  session?: false;
}

interface AnyRead {
  path: string;
  label?: string;
  params?: Record<string, string>;
  name?: string;
  of?: string | number;
  ofInSession?: true;
  suffix?: string;
  format?(value: Leaf): string;
  text?(stats: object): string;
  unset?: boolean;
  hidden?(stats: object): boolean;
  glossary?: string;
  trim?: boolean;
}

interface AnyStat extends AnyRead {
  color: string | ((value: number, stats: object) => string);
  short?: string;
  icon?: string;
  shown?(stats: object): boolean;
  session?: false;
}

type AnyComputed = ComputedProps<object>;

interface LevelText extends Pick<Level, "maxedWord" | "colors"> {
  key: string;
  label?: string;
  current: string;
  natural: string;
  next: string;
  progression: LevelProgression;
  progress?: string;
}

export interface StatsGame<G, M extends string> {
  Overview?(props: { mode: M; period?: string }): ReactNode;
  Page(props: { mode: M; submode: string | null; period?: string }): ReactNode;
  heading?(page: GameFrame): Partial<Heading>;
  level(stats: G, mode: M): LevelText | null;
  sessionProgression?: true;
  // A link preview shows what this place stores of Wins, Losses and WLR.
  record(mode: M, submode: string | null): RecordPlace<G> | null;
}

type RecordPlace<G> =
  StatPath<G> extends infer P
    ? P extends `${infer Place}.wins`
      ? Place
      : P extends "wins"
        ? ""
        : never
    : never;

type SharedContent = Omit<GameContent, "ranked"> & {
  ranked: Set<string>;
};

export type StatsPage = GameStatsPage & SharedContent;

export const shareContent = (content: GameContent): SharedContent => ({
  ...content,
  ranked: new Set(content.ranked),
});

type StatsSource =
  | { kind: "player" | "session"; page: StatsPage }
  | { kind: "compare"; a: StatsPage; b: StatsPage };

export const StatsContext = createContext<StatsSource | null>(null);

function useSource(): StatsSource {
  const source = use(StatsContext);
  if (!source) throw new Error("A game's stats parts need a StatsContext");
  return source;
}

function usePlayerPage() {
  const source = useSource();
  if (source.kind === "compare")
    throw new Error("A comparison shows no lists or selections");
  return { page: source.page, session: source.kind === "session" };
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

function formatValue(stat: AnyRead, raw: unknown, stats: object): Leaf {
  if (stat.text) return stat.text(stats);
  if (stat.format) return stat.format(raw as Leaf);
  return typeof raw === "string" ? raw : Number(raw ?? 0);
}

type ValueOptions = { session?: boolean; selection?: boolean };

export function getStatValue(
  stat: AnyRead,
  page: StatsPage,
  { session = false, selection = false }: ValueOptions = {},
): Omit<StatCell, "key" | "color"> {
  const { stats } = page;
  const raw = readValue(stat, stats);
  const hidden = stat.hidden?.(stats) ?? false;
  const unset = stat.unset === true && !raw;
  const ranked =
    !session && !selection && !hidden && !unset && page.ranked.has(stat.path);
  const name =
    stat.name ?? (stat.label === undefined ? page.names[stat.path] : undefined);
  let of: number | undefined;
  if (stat.of !== undefined && (!session || stat.ofInSession)) {
    of =
      typeof stat.of === "number"
        ? stat.of
        : toFinite(Number(readStat(stats, stat.of) ?? 0));
  }

  return {
    label:
      stat.label ?? `stats.${stat.path.slice(stat.path.lastIndexOf(".") + 1)}`,
    ...(name !== undefined && { name }),
    ...(stat.params && { params: stat.params }),
    value: formatValue(stat, raw, stats),
    ...(hidden && { hidden }),
    ...(stat.suffix && !hidden && { suffix: stat.suffix }),
    ...(of !== undefined && { of }),
    leaderboard: ranked ? `stats.${page.game.key}.${stat.path}` : null,
    ...(stat.glossary && { glossary: stat.glossary }),
    ...(stat.trim && { trim: true }),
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
    color:
      typeof stat.color === "function"
        ? stat.color(value, page.stats)
        : stat.color,
    ...(stat.icon && { icon: stat.icon }),
    ...(options.selection && { inline: true }),
  };
}

const getComputedCell = (stat: AnyComputed, page: StatsPage): StatCell => ({
  key: stat.label,
  label: stat.label,
  value: toFinite(stat.value(page.stats)),
  leaderboard: null,
  color: stat.color,
});

type Shown = Pick<AnyStat, "session" | "shown">;

function isShown(stat: Shown, source: StatsSource) {
  if (source.kind === "compare")
    return (
      !stat.shown || (stat.shown(source.a.stats) && stat.shown(source.b.stats))
    );
  if (source.kind === "session" && stat.session === false) return false;
  return !stat.shown || stat.shown(source.page.stats);
}

export function usePage(): StatsPage {
  const source = useSource();
  return source.kind === "compare" ? source.a : source.page;
}

export function useStats<G>(): G {
  return usePage().stats as G;
}

export function getList(page: StatsPage, name: string): string[] {
  const list = page.lists[name];
  if (!list) throw new Error(`content.game sent no ${name} list`);
  return list;
}

export function useStatList<G>(name: string): StatPath<G>[] {
  return getList(usePage(), name) as StatPath<G>[];
}

export function useMovedPaths<P extends string>(paths: P[]): P[] {
  const source = useSource();
  if (source.kind !== "session") return paths;
  return paths.filter(
    (path) =>
      getStatValue({ path }, source.page, { session: true }).value !== 0,
  );
}

export const doneColor = (value: number) => (value > 0 ? "§a" : "§c");

export const countAt = (stats: object, path: string) =>
  Number(readStat(stats, path)) || 0;

// A tie keeps the given order, as the card's ranking does.
export const rankPaths = <P extends string>(stats: object, paths: P[]) =>
  paths.toSorted((a, b) => countAt(stats, b) - countAt(stats, a));

export function modeName(page: GameFrame, mode: string) {
  const option = page.modes.find(({ key }) => key === mode);
  if (!option) throw new Error(`The page has no ${mode} mode`);
  return option.name;
}

// The game nav's name for a game, as the card names it.
export function gameName(page: GameFrame, id: string) {
  const game = page.games.find((game) => game.id === id);
  if (!game) throw new Error(`The game nav has no ${id}`);
  return game.name;
}

// A page with a mode per game (Quests) titles each with the game's own name.
export const gameHeading = (page: GameFrame): Partial<Heading> =>
  page.mode === "overall"
    ? { word: null }
    : { word: null, mode: `§l${gameName(page, page.mode)}` };

function Stat(stat: AnyStat) {
  const source = useSource();
  const side = use(CompareSide);
  if (!isShown(stat, source)) return null;

  if (source.kind === "compare") {
    const [page, other] =
      side === 0 ? [source.a, source.b] : [source.b, source.a];
    return (
      <CompareStat cell={getCell(stat, page)} other={getCell(stat, other)} />
    );
  }

  const { page } = source;
  return (
    <GameStat
      cell={getCell(stat, page, { session: source.kind === "session" })}
      username={page.username}
    />
  );
}

function ComputedStat(stat: AnyComputed) {
  const source = useSource();
  const side = use(CompareSide);
  if (!isShown(stat, source)) return null;

  if (source.kind === "compare") {
    const [page, other] =
      side === 0 ? [source.a, source.b] : [source.b, source.a];
    return (
      <CompareStat
        cell={getComputedCell(stat, page)}
        other={getComputedCell(stat, other)}
      />
    );
  }

  const { page } = source;
  return (
    <GameStat cell={getComputedCell(stat, page)} username={page.username} />
  );
}

function Selection(props: AnyStat) {
  const source = useSource();
  const { page, session } = usePlayerPage();
  if (!isShown(props, source)) return null;
  return (
    <SelectionStat cell={getCell(props, page, { session, selection: true })} />
  );
}

const PlainLines = createContext(false);
const TickedLines = createContext(false);

function StatLine(props: AnyStat) {
  const { page, session } = usePlayerPage();
  const plain = use(PlainLines);
  const ticks = use(TickedLines);
  return (
    <ListStat
      cell={getCell(props, page, { session })}
      username={page.username}
      plain={plain}
      ticks={ticks}
    />
  );
}

type GamePart<G> = <P extends StatPath<G> & string>(
  props: StatProps<G, P>,
) => ReactNode;

// Each game's copy of the parts checks its paths against its own stats.
export const partsFor = <G extends object>() =>
  ({ Stat, ComputedStat, Selection, StatLine, Ranking }) as unknown as {
    Stat: GamePart<G>;
    ComputedStat: (props: ComputedProps<G>) => ReactNode;
    Selection: GamePart<G>;
    StatLine: GamePart<G>;
    Ranking: (props: RankingProps<StatPath<G>>) => ReactNode;
  };

type Parent = { children?: ReactNode };

// A table lays out its rows by the stats they show, so a table holds only
// rows, stats and selections, which it can count.
function countStats(children: ReactNode, source: StatsSource): number {
  let count = 0;

  Children.forEach(children, (child) => {
    if (!isValidElement<Parent>(child)) return;
    if (child.type === Stat || child.type === ComputedStat)
      count += isShown(child.props as Shown, source) ? 1 : 0;
    else if (child.type === StatRow || child.type === Fragment)
      count += countStats(child.props.children, source);
    else if (child.type !== Selections)
      throw new Error("A stats table holds only rows, stats and selections");
  });

  return count;
}

const tableRows = (children: ReactNode): ReactElement<Parent>[] =>
  Children.toArray(children)
    .filter((child) => isValidElement<Parent>(child))
    .flatMap((child) =>
      child.type === Fragment ? tableRows(child.props.children) : [child],
    );

function measureRows(children: ReactNode, source: StatsSource) {
  const rows = tableRows(children);
  const counts = rows.map((row) =>
    row.type === StatRow ? countStats(row.props.children, source) : 0,
  );

  return {
    widest: Math.max(0, ...counts),
    count: counts.reduce((sum, stats) => sum + stats, 0),
    shown:
      counts.some((count) => count > 0) ||
      rows.some((row) => row.type === Selections),
  };
}

// A game's own component in an aside counts as shown: only the tables given
// here can be counted.
function asideShown(aside: ReactNode, source: StatsSource): boolean {
  return Children.toArray(aside).some((child) => {
    if (!isValidElement<Parent & { session?: false }>(child)) return false;
    if (child.type === Fragment)
      return asideShown(child.props.children, source);
    if (child.type !== StatTable) return true;
    if (source.kind === "session" && child.props.session === false)
      return false;
    return measureRows(child.props.children, source).shown;
  });
}

export function StatRow({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  const source = useSource();
  if (source.kind === "compare") return children;
  const count = countStats(children, source);
  if (count === 0) return null;
  return (
    <StatGridRow title={title} count={count}>
      {children}
    </StatGridRow>
  );
}

export function SessionLevelBar({ level }: { level: Level }) {
  const { t } = useTranslation();
  const { current, next, progression } = level;

  return (
    <Box className="text-center content:mc-crisp">
      {progression.max === undefined ? (
        <span className="font-bold text-mc-aqua">{t("game.maxed")}</span>
      ) : (
        <>
          <span aria-hidden>
            <MinecraftText>
              {`${current} ${minigameXpBar(progression.percent)} ${next}`}
            </MinecraftText>
          </span>
          <span className="sr-only">
            <MinecraftText>
              {t("game.levelBar", { current, next })}
            </MinecraftText>
          </span>
        </>
      )}
    </Box>
  );
}

export function Selections({ children }: { children: ReactNode }) {
  if (useSource().kind === "compare") return null;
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
  const source = useSource();
  const section = { ...heading, title: heading.title ?? null };
  const { widest, count, shown } = measureRows(children, source);

  if (source.kind === "compare") {
    if (count === 0) return null;
    const titled = heading.title !== undefined || heading.name !== undefined;

    return (
      <CompareSides
        title={titled && <SectionTitle section={section} />}
        count={count}
        sides={[
          <PlayerRowName key="a" page={source.a} />,
          <PlayerRowName key="b" page={source.b} />,
        ]}
      >
        {children}
      </CompareSides>
    );
  }

  if (!shown) return null;

  return (
    <StatGrid
      heading={section}
      widest={widest}
      headline={headline}
      overview={overview}
    >
      {children}
    </StatGrid>
  );
}

export function Sidebar({
  selections,
  children,
}: {
  selections?: ReactNode;
  children: ReactNode;
}) {
  return (
    <TableGrid heading={{}} overview>
      <StatRow>{children}</StatRow>
      {selections && <Selections>{selections}</Selections>}
    </TableGrid>
  );
}

export function StatTable({
  session,
  children,
  ...heading
}: TableHeading & { session?: false; children: ReactNode }) {
  if (useSource().kind === "session" && session === false) return null;
  return <TableGrid heading={heading}>{children}</TableGrid>;
}

export function MainTable({
  aside,
  children,
  ...heading
}: TableHeading & { aside?: ReactNode; children: ReactNode }) {
  const source = useSource();
  const table = (
    <TableGrid heading={heading} headline>
      {children}
    </TableGrid>
  );

  if (source.kind === "compare") {
    return (
      <>
        {table}
        {aside}
      </>
    );
  }

  const shown = asideShown(aside, source);
  if (!measureRows(children, source).shown && !shown) return null;

  return <HeadlinePanels aside={shown && aside}>{table}</HeadlinePanels>;
}

interface RankingProps<P extends string> {
  paths: P[];
  // Rows of `size` stats, the nth row in the nth color, the last repeating.
  size: number;
  colors: string[];
  name?(path: P): string;
}

// The card's ranking: its stats highest first, each row a color further down.
function Ranking({ paths, size, colors, name }: RankingProps<string>) {
  const stats = useStats<object>();
  // A comparison colors each side by that player's own ranking.
  const color = (path: string) => (_value: number, side: object) => {
    const rows = arrayGroup(rankPaths(side, paths), size);
    const row = rows.findIndex((ranked) => ranked.includes(path));
    return colors[Math.min(row, colors.length - 1)];
  };

  return (
    <MainTable>
      {arrayGroup(rankPaths(stats, paths), size).map((row, index) => (
        <StatRow key={index}>
          {row.map((path) => (
            <Stat
              key={path}
              path={path}
              color={color(path)}
              name={name?.(path)}
            />
          ))}
        </StatRow>
      ))}
    </MainTable>
  );
}

export function SubTables({ children }: { children: ReactNode }) {
  if (useSource().kind === "compare") return children;
  return <BoxPanels>{children}</BoxPanels>;
}

interface ListProps {
  title?: string;
  plain?: boolean;
  ticks?: boolean;
  collapsed?: boolean;
  // Two lines across on a phone, where each fits half its width.
  pairs?: boolean;
  session?: false;
  children: ReactNode;
}

const ListFilter = createContext("");
const PairedLines = createContext(false);

type Line = ReactElement<AnyStat>;

function collectLines(children: ReactNode): Line[] {
  const lines: Line[] = [];

  for (const child of Children.toArray(children)) {
    if (!isValidElement<Parent>(child)) continue;
    if (child.type === ListRow)
      lines.push(...collectLines(child.props.children));
    else if (child.type === StatLine) lines.push(child as Line);
    else throw new Error("A stats list holds only lines and rows of them");
  }

  return lines;
}

function useLineFilter() {
  const { page, session } = usePlayerPage();
  const labelText = useLabelText();

  return (lines: Line[], filter: string) => {
    const matches = wordMatcher(filter);
    return lines.filter((line) =>
      matches(labelText(getCell(line.props, page, { session }))),
    );
  };
}

// A row of a list under the card's own heading for it (Dropper's §cHard).
export function ListRow({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  const filterLines = useLineFilter();
  const lines = filterLines(collectLines(children), use(ListFilter));
  const pairs = use(PairedLines);
  if (lines.length === 0) return null;

  return (
    <>
      <ListRowName name={name} />
      <ListLines pairs={pairs}>{lines}</ListLines>
    </>
  );
}

function ShownList({
  title,
  plain = false,
  ticks = false,
  collapsed = false,
  pairs = false,
  children,
}: Omit<ListProps, "session">) {
  const filterLines = useLineFilter();
  const filter = use(ListFilter);
  const all = collectLines(children);
  const lines = filterLines(all, filter);
  if (all.length === 0) return null;

  const heading = { title: title ?? null };
  const rows = Children.toArray(children).some(
    (child) => isValidElement(child) && child.type === ListRow,
  );
  const shown = rows ? (
    <div className={cn("flex flex-col", BOX_GAP)}>{children}</div>
  ) : (
    <ListLines pairs={pairs}>{lines}</ListLines>
  );

  return (
    <PlainLines value={plain}>
      <TickedLines value={ticks}>
        <PairedLines value={pairs}>
          {collapsed ? (
            <FoldedList
              heading={heading}
              shown={lines.length}
              total={all.length}
              filtering={filter.trim() !== ""}
            >
              {shown}
            </FoldedList>
          ) : (
            <ListPanel heading={heading}>{shown}</ListPanel>
          )}
        </PairedLines>
      </TickedLines>
    </PlainLines>
  );
}

export function StatList({ session, ...list }: ListProps) {
  const { kind } = useSource();
  if (kind === "compare" || (kind === "session" && session === false))
    return null;
  return <ShownList {...list} />;
}

function SearchedLists({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const n = useNumberFormat();
  const [filter, setFilter] = useState("");
  const filterLines = useLineFilter();
  const { session } = usePlayerPage();
  const lists = Children.toArray(children).filter((list) => {
    if (!isValidElement<ListProps>(list) || list.type !== StatList)
      throw new Error("A stats search holds only lists");
    return !session || list.props.session !== false;
  }) as ReactElement<ListProps>[];
  const lines = lists.flatMap((list) => collectLines(list.props.children));
  if (lines.length === 0) return null;

  const shown = filterLines(lines, filter).length;

  return (
    <>
      <FilterBox
        value={filter}
        onChange={setFilter}
        label={t("game.filter")}
        count={t("filter.count", { shown: n(shown), total: n(lines.length) })}
      />
      {shown === 0 && <NoStatMatches query={filter} />}
      <ListFilter value={filter}>{children}</ListFilter>
    </>
  );
}

// One filter box above the long lists in it searches them all.
export function StatSearch({ children }: { children: ReactNode }) {
  if (useSource().kind === "compare") return null;
  return <SearchedLists>{children}</SearchedLists>;
}
