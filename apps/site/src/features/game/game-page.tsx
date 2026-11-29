/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Background, backgroundFor } from "~/components/ui/background";
import { Box } from "~/components/ui/box";
import { Check } from "~/components/icons/check";
import { Chevron } from "~/components/icons/chevron";
import { Command } from "~/components/ui/command";
import { Cross } from "~/components/icons/cross";
import {
  Children,
  type ReactNode,
  type Ref,
  createContext,
  use,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { GameNav } from "./game-nav";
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
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  MinecraftText,
  colorClass,
  getColorStyle,
  leadingColorClass,
} from "~/components/ui/minecraft-text";
import { MiniHeader } from "~/features/player/mini-header";
import { PanelToggle, SharePanel } from "~/features/player/share-panel";
import { RefreshBar } from "~/features/player/refresh-bar";
import { SkinBust } from "~/components/ui/skin";
import { StatInfo } from "./stat-info";
import { cn } from "~/lib/util";
import {
  type GameFrame,
  type Heading,
  gamePageQuery,
  headingText,
  modeSearch,
  periodSearch,
  submodeSearch,
  unfurlCard,
} from "./game-data";
import { imageSize } from "@statsify/profiles/protocol";
import { minigameXpBar } from "~/components/ui/progression";
import { orpc } from "~/lib/orpc";
import { refreshGame } from "~/features/player/player-actions";
import { addRecentPlayer } from "~/features/player/recent";
import { removeFormatting } from "@statsify/util/util";
import { useExactNumber, useNumberFormat } from "~/i18n/use-number-format";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { StatCell as Stat, StatSection } from "@statsify/contract";
import type { LevelProgression } from "@statsify/util/util";

export interface Level {
  label: string;
  current: string;
  natural: string;
  next: string;
  progression: LevelProgression;
  progress: string;
  maxedWord?: "maxed" | "prestiged";
  colors?: { current: string; slash: string; max: string; maxed: string };
  leaderboard: string | null;
}

const LABEL_NAMESPACES = ["default", "site"];

const ODD_LAST = "max-sm:[&>:last-child:nth-child(odd)]:col-span-2";

const COLUMNS = [
  "grid-cols-1",
  "grid-cols-1",
  "grid-cols-snap-2",
  `grid-cols-snap-2 sm:grid-cols-snap-3 ${ODD_LAST}`,
  `grid-cols-snap-2 sm:grid-cols-snap-4 ${ODD_LAST}`,
  `grid-cols-snap-2 sm:grid-cols-snap-5 ${ODD_LAST}`,
];

const MOST_COLUMNS = COLUMNS.length - 1;

const getGridColumns = (count: number, headline: boolean) =>
  headline && count === 3
    ? "grid-cols-snap-3"
    : COLUMNS[
        count <= MOST_COLUMNS
          ? count
          : Math.ceil(count / Math.ceil(count / MOST_COLUMNS))
      ];

const sectionColumns = (rows: Stat[][]) =>
  Math.max(
    0,
    ...rows
      .filter((row) => !row.every((cell) => cell.inline))
      .map((row) => row.length),
  );

// Both server and browser choose the switcher by option count.
const PHONE_TABS = 4;
const DESKTOP_TABS = 10;

const BOX_COLUMNS = [
  "",
  "",
  "lg:grid-cols-snap-2",
  "lg:grid-cols-snap-3",
  "lg:grid-cols-snap-2",
];

export function BoxPanels({ children }: { children: ReactNode }) {
  const count = Children.toArray(children).length;
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-2",
        BOX_COLUMNS[Math.min(count, BOX_COLUMNS.length - 1)],
      )}
    >
      {children}
    </div>
  );
}

const HeadlineAlone = createContext(false);

export function HeadlinePanels({
  aside,
  children,
}: {
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_round(down,40%,8px)]">
      <HeadlineAlone value={!aside}>{children}</HeadlineAlone>
      {aside && <div className="flex flex-col gap-2">{aside}</div>}
    </div>
  );
}

const OverviewPlace = createContext<string | undefined>(undefined);

export function GameShell({
  page,
  heading,
  level,
  overview,
  children,
}: {
  page: GameFrame;
  heading: Heading;
  level: Level | null;
  overview: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const nametag = useRef<HTMLDivElement>(null);
  const shareId = useId();
  const [sharing, setSharing] = useState(false);

  useEffect(
    () => addRecentPlayer({ uuid: page.uuid, name: page.username }),
    [page.uuid, page.username],
  );

  const mode = modeSearch(page, page.mode);
  const submode = submodeSearch(page, page.submode);
  const period = periodSearch(page, page.period);
  // The card the page unfurls with, as its route's head picks it.
  const card = new URLSearchParams({
    game: page.game.key,
    ...(mode && { mode }),
    ...(submode && { submode }),
    ...(period && { period }),
    v: String(page.updatedAt),
  });
  const cardSize = imageSize(unfurlCard(page), "og");

  const refresh = async (
    deadline: AbortSignal,
    auto: boolean,
    token: string | undefined,
  ) => {
    const result = await refreshGame({
      data: {
        uuid: page.uuid,
        game: page.game.key,
        mode,
        submode,
        period,
        auto,
        token,
      },
      signal: deadline,
    });

    if (result.ok) {
      await queryClient.invalidateQueries({
        queryKey: orpc.player.key({ input: { uuid: page.uuid } }),
        refetchType: "none",
      });
      queryClient.setQueryData(
        gamePageQuery(page.uuid, page.game.key, mode, submode, period).queryKey,
        result.data,
      );
    }

    return result;
  };

  const shareToggle = (
    <PanelToggle
      open={sharing}
      controls={shareId}
      onToggle={() => setSharing(!sharing)}
    >
      {t("player.share.open")}
    </PanelToggle>
  );

  return (
    <div className="relative grow">
      <Background
        background={backgroundFor(page.game.key)}
        priority
        viewport
        className="h-full"
        mask="linear-gradient(rgb(255 255 255) 30%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="absolute h-full w-full bg-[rgb(17_17_17_/0.7)] -z-10" />
      <MiniHeader
        watch={nametag}
        uuid={page.uuid}
        name={page.displayName}
        game={`${page.game.name}${heading.mode ? ` §r(${heading.mode}§r)` : ""}`}
      />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-[fit-content(50%)_minmax(0,1fr)]">
          <GameHeader
            ref={nametag}
            page={page}
            heading={heading}
            actions={shareToggle}
            refresh={
              <RefreshBar
                updatedAt={page.updatedAt}
                expiresAt={page.expiresAt}
                refresh={refresh}
                auto
                beside={shareToggle}
              />
            }
            className={cn(
              level && overview && "lg:row-span-2",
              !level && !overview && "md:col-span-2 md:w-fit",
            )}
          />
          {level && <LevelPanel level={level} username={page.username} />}
          <OverviewPlace
            value={level ? "md:col-span-2 lg:col-span-1" : "md:self-center"}
          >
            {overview}
          </OverviewPlace>
          <RefreshBar
            updatedAt={page.updatedAt}
            expiresAt={page.expiresAt}
            refresh={refresh}
            auto
            row
            className="max-md:hidden md:col-span-2 md:mt-2"
          />
        </div>
        {sharing && (
          <SharePanel
            id={shareId}
            name={page.username}
            card={{ src: `/og/${page.uuid}.png?${card}`, ...cardSize }}
            file={`${[page.username, page.game.key, mode, submode, period].filter(Boolean).join("-")}.png`}
          />
        )}
        <div className="relative flex flex-wrap items-start gap-x-2 gap-y-4 empty:hidden">
          {page.games.length > 1 && (
            <GameNav
              games={page.games}
              username={page.username}
              current={page.game.key}
              className="shrink-0"
            />
          )}
          {page.modes.length > 1 && <ModeSwitcher page={page} />}
        </div>
        {page.submodes.length > 1 && (
          <ModeSwitcher page={page} kind="submode" />
        )}
        {(page.periods?.length ?? 0) > 1 && (
          <ModeSwitcher page={page} kind="period" />
        )}
        {page.window && <PeriodDates {...page.window} />}
        {page.games.find(({ key }) => key === page.game.key)?.played ===
          false && (
          <NeverPlayed
            name={page.username}
            game={removeFormatting(page.game.name)}
          />
        )}
        <p className="text-mc-1 text-mc-gray">
          {t("game.hint", { name: page.username })}{" "}
          <Link
            to="/{-$locale}/leaderboards/$field"
            params={{ field: page.game.key }}
            search={{ mode: page.mode }}
            hash={page.mode}
            className="text-mc-yellow underline underline-offset-2"
          >
            {t("leaderboards.gameTitle", {
              game: removeFormatting(page.game.name),
            })}
          </Link>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-mc-1 text-mc-gray">
          {t("game.discord")}
          <Command command={botCommand(page)} />
          <a
            href="/invite-user"
            target="_blank"
            rel="noreferrer"
            className="text-mc-yellow underline underline-offset-2"
          >
            {t("game.addApp")}
            <span className="sr-only"> {t("nav.newTab")}</span>
          </a>
        </p>
        {children}
      </div>
    </div>
  );
}

// The Quests command takes the period as a subcommand.
function botCommand({ game, period, username }: GameFrame) {
  return `/${game.key}${period === undefined ? "" : ` ${period}`} player:${username}`;
}

export function NeverPlayed({ name, game }: { name: string; game: string }) {
  const { t } = useTranslation();
  return (
    <p className="text-mc-1 text-mc-yellow">
      {t("game.neverPlayed", { name, game })}
    </p>
  );
}

export function NoStatMatches({ query }: { query: string }) {
  const { t } = useTranslation();
  return (
    <p className="text-mc-1.5 text-mc-gray text-center">
      {t("game.noMatches", { query: query.trim() })}
    </p>
  );
}

export function GameHeader({
  page,
  heading,
  actions,
  refresh,
  className,
  ref,
}: {
  page: GameFrame;
  heading: Heading;
  /** Buttons under the title that open panels under the header. */
  actions?: ReactNode;
  /**
   * The refresh bar, in place of `actions` on phones (it carries them), so the
   * tables start higher.
   */
  refresh?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  const { t } = useTranslation();

  return (
    <Box
      ref={ref}
      className={cn(
        "content:flex content:h-full content:items-center content:gap-4",
        className,
      )}
    >
      <SkinBust
        uuid={page.uuid}
        className="h-24 w-16 shrink-0 sm:h-40 sm:w-28"
      />
      <div className="flex min-w-0 grow flex-col">
        <h1 className="flex flex-col gap-2">
          <Link
            to="/{-$locale}/player/$name"
            params={{ name: page.username }}
            className="wrap-break-word text-mc-2 hover:underline"
          >
            <MinecraftText>{page.displayName}</MinecraftText>
          </Link>
          {/* Screen readers need a separator between the name and game. */}
          <span className="sr-only"> · </span>
          <MinecraftText className="text-mc-1.5">
            {headingText({ game: page.game, heading }, (key) => t(key))}
          </MinecraftText>
        </h1>
        {actions && (
          <div
            className={cn(
              "flex flex-wrap gap-x-4",
              refresh !== undefined && "max-md:hidden",
            )}
          >
            {actions}
          </div>
        )}
        {refresh !== undefined && (
          <div className="mt-2 md:hidden">{refresh}</div>
        )}
      </div>
    </Box>
  );
}

export function LevelPanel({
  level,
  username,
  className,
}: {
  level: Level;
  username: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const statName = useStatName();
  const { current, max, percent } = level.progression;
  const { colors } = level;
  const label = t(`default:${level.label}`);
  const full = statName(level.label);
  const value = <MinecraftText>{level.current}</MinecraftText>;

  return (
    <Box
      className={cn(
        "content:flex content:h-full content:flex-col content:items-center content:justify-center content:gap-3 content:text-center",
        className,
      )}
    >
      <dl className="max-w-full">
        <StatCell
          label={
            level.leaderboard ? (
              <Spoken full={full}>{label}</Spoken>
            ) : (
              <Hint full={full}>{label}</Hint>
            )
          }
          value={
            level.leaderboard ? (
              <LeaderboardLink
                field={level.leaderboard}
                username={username}
                stat={label}
                full={full}
              >
                {value}
              </LeaderboardLink>
            ) : (
              value
            )
          }
          color={leadingColorClass(level.current)}
          className="relative wrap-break-word"
        />
      </dl>
      {max !== undefined && (
        <>
          <div aria-hidden>
            <MinecraftText className="text-mc-1.5">{`${level.natural} ${minigameXpBar(percent)} ${level.next}`}</MinecraftText>
          </div>
          <span className="sr-only">
            <MinecraftText>
              {t("game.levelBar", { current: level.natural, next: level.next })}
            </MinecraftText>
          </span>
        </>
      )}
      <dl>
        <InlineStat
          label={
            <Hint full={statName(level.progress)}>
              {t(`default:${level.progress}`)}
            </Hint>
          }
          value={
            max === undefined ? (
              <span
                className={cn("font-bold", colorClass(colors?.maxed ?? "§b"))}
              >
                {t(`game.${level.maxedWord ?? "maxed"}`)}
              </span>
            ) : (
              <>
                <span className={colorClass(colors?.current ?? "§b")}>
                  <StatNumber value={current} />
                </span>
                {colors ? (
                  <span className={colorClass(colors.slash)}>/</span>
                ) : (
                  "/"
                )}
                <span className={colorClass(colors?.max ?? "§a")}>
                  <StatNumber value={max} />
                </span>
              </>
            )
          }
        />
      </dl>
    </Box>
  );
}

type PanelHeading = Pick<StatSection, "title" | "name" | "color">;

function SectionTitle({ section }: { section: PanelHeading }) {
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

function PanelTitle({ section }: { section: PanelHeading }) {
  return (
    <h2 className="text-mc-1.5 font-bold">
      <SectionTitle section={section} />
    </h2>
  );
}

const hasHeading = (heading?: PanelHeading): heading is PanelHeading =>
  heading !== undefined && (heading.title !== null || Boolean(heading.name));

const ROW_HEADING =
  "flex items-center gap-3 text-mc-1 text-mc-gray before:h-0.5 before:grow before:bg-white/10 after:h-0.5 after:grow after:bg-white/10";

const TableColumns = createContext("");

// A row's heading sits under the panel's, or takes its level where the panel
// has none (the headline table).
const UnderHeading = createContext(false);

export function StatGrid({
  heading,
  widest,
  headline = false,
  overview = false,
  children,
}: {
  heading?: PanelHeading;
  widest: number;
  headline?: boolean;
  overview?: boolean;
  children: ReactNode;
}) {
  const alone = use(HeadlineAlone);
  const place = use(OverviewPlace);
  const columns = getGridColumns(widest, headline);
  const titled = hasHeading(heading);

  return (
    <Box
      className={cn(headline && alone && "lg:col-span-2", overview && place)}
      title={titled ? <PanelTitle section={heading} /> : undefined}
    >
      <div className="flex flex-col gap-4">
        <UnderHeading value={titled}>
          <TableColumns value={columns}>{children}</TableColumns>
        </UnderHeading>
      </div>
    </Box>
  );
}

export function StatGridRow({
  title,
  selections = false,
  children,
}: {
  title?: string | null;
  selections?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const columns = use(TableColumns);
  const RowHeading = use(UnderHeading) ? "h3" : "h2";
  const cells = selections ? (
    <dl className="flex flex-col gap-2">{children}</dl>
  ) : (
    <dl className={cn("grid gap-x-2 gap-y-4", columns)}>{children}</dl>
  );

  if (!title) return cells;

  return (
    <div className="flex flex-col gap-2">
      <RowHeading className={ROW_HEADING}>{t(title)}</RowHeading>
      {cells}
    </div>
  );
}

export function ListLines({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </dl>
  );
}

export function ListPanel({
  heading,
  children,
}: {
  heading?: PanelHeading;
  children: ReactNode;
}) {
  return (
    <Box
      title={hasHeading(heading) ? <PanelTitle section={heading} /> : undefined}
    >
      {children}
    </Box>
  );
}

export function ListRows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export function ListRowLines({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className={ROW_HEADING}>
        <MinecraftText>{name}</MinecraftText>
      </h3>
      <ListLines>{children}</ListLines>
    </div>
  );
}

export function FoldedList({
  heading,
  shown,
  total,
  filtering,
  children,
}: {
  heading: PanelHeading;
  shown: number;
  total: number;
  filtering: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  return (
    <Box>
      <details open={filtering} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <Chevron className="size-6 shrink-0 text-mc-gray transition-transform group-open:rotate-90" />
          <h2 className="text-mc-1.5 font-bold">
            <SectionTitle section={heading} />
          </h2>
          <span className="text-mc-1.5 text-mc-gray">
            (
            {filtering
              ? t("filter.count", { shown: n(shown), total: n(total) })
              : n(total)}
            )
          </span>
        </summary>
        <div className="pt-3">{children}</div>
      </details>
    </Box>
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
      widest={sectionColumns(section.rows)}
      headline={headline}
    >
      {section.rows.map((row, index) => {
        const selections = row.every((cell) => cell.inline);
        return (
          <StatGridRow
            key={index}
            title={section.rowTitles?.[index]}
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

function useStatLabel(cell: Stat): { text: string; full?: string } {
  const text = useLabelText()(cell);
  const full = useStatName()(cell.label);
  return { text, full: cell.name === undefined ? full : undefined };
}

function StatLabel({ cell }: { cell: Stat }) {
  const text = useLabelText()(cell);
  return cell.name === undefined ? (
    text
  ) : (
    <MinecraftText>{`${cell.color}${cell.name}`}</MinecraftText>
  );
}

export function useLabelText(): (cell: Stat) => string {
  const { t } = useTranslation();
  return (cell) =>
    cell.name === undefined
      ? t(cell.label, { ns: LABEL_NAMESPACES, ...cell.params })
      : removeFormatting(cell.name);
}

function StatValue({ cell, linked = false }: { cell: Stat; linked?: boolean }) {
  if (cell.hidden) return <Hidden />;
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
      <span className="text-mc-1 text-mc-gray">
        /<StatNumber value={cell.of} trim={cell.trim} linked={linked} />
      </span>
    </>
  );
}

export function GameStat({ cell, username }: { cell: Stat; username: string }) {
  const { t } = useTranslation();
  const exact = useExactNumber();
  const label = useStatLabel(cell);
  const value = <StatValue cell={cell} linked={cell.leaderboard !== null} />;
  const { className, style } = getColorStyle(cell.color);
  const shown = cell.short ? (
    t(cell.short, { ns: LABEL_NAMESPACES })
  ) : (
    <StatLabel cell={cell} />
  );
  const glossary =
    cell.glossary ??
    (label.full === undefined ? undefined : glossaryKey(cell.label));

  return (
    <StatCell
      label={
        cell.leaderboard ? (
          <Spoken full={label.full}>{shown}</Spoken>
        ) : (
          <Hint full={label.full}>{shown}</Hint>
        )
      }
      info={glossary && <StatInfo glossary={glossary} label={label.text} />}
      value={
        cell.leaderboard ? (
          <LeaderboardLink
            field={cell.leaderboard}
            username={username}
            stat={label.text}
            full={label.full}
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
      className="relative"
    />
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
    <div
      className={cn(
        "relative flex min-h-11 min-w-0 items-center gap-2 py-1 text-mc-1",
        className,
      )}
      style={style}
    >
      {cell.icon && hasGameIcon(cell.icon) && (
        <span aria-hidden className="size-8 shrink-0">
          <GameIcon game={cell.icon} />
        </span>
      )}
      <dt className={cn("min-w-0 grow truncate", !plain && "font-bold")}>
        {cell.leaderboard ? (
          <Spoken full={label.full}>
            <StatLabel cell={cell} />
          </Spoken>
        ) : (
          <Hint full={label.full}>
            <StatLabel cell={cell} />
          </Hint>
        )}
      </dt>
      <dd className="shrink-0">
        {cell.leaderboard ? (
          <LeaderboardLink
            field={cell.leaderboard}
            username={username}
            stat={label.text}
            full={label.full}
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
      color={className}
      style={style}
    />
  );
}

const markWords = (
  counted: NonNullable<GameFrame["modes"][number]["mostPlayed"]>,
) => (counted === "wins" ? "game.mostWins" : "game.mostPlayed");

const SWITCHER_WORDS = {
  mode: { nav: "game.modes", select: "game.mode" },
  submode: { nav: "game.submodes", select: "game.submode" },
  period: { nav: "game.periods", select: "game.period" },
} as const;

export function ModeSwitcher({
  page,
  kind = "mode",
}: {
  page: GameFrame;
  kind?: keyof typeof SWITCHER_WORDS;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const id = useId();
  const periods = (page.periods ?? []).map((key) => ({
    key,
    name: t(`game.periodNames.${key}`),
  }));
  const options: GameFrame["modes"] = {
    mode: page.modes,
    submode: page.submodes,
    period: periods,
  }[kind];
  const current = {
    mode: page.mode,
    submode: page.submode,
    period: page.period ?? null,
  }[kind];
  const mode = modeSearch(page, page.mode);
  const submode = submodeSearch(page, page.submode);
  const period = periodSearch(page, page.period);
  const search = (key: string) => {
    if (kind === "mode")
      return { mode: modeSearch(page, key), submode: undefined, period };
    if (kind === "submode")
      return { mode, submode: submodeSearch(page, key), period };
    return { mode, submode, period: periodSearch(page, key) };
  };
  const name = (option: (typeof options)[number]) =>
    option.selected ? t("game.selected", { name: option.name }) : option.name;
  const phoneTabs = options.length <= PHONE_TABS;
  const desktopTabs = options.length <= DESKTOP_TABS;
  const mostPlayed = options.find((option) => option.mostPlayed);
  const marked = mostPlayed?.mostPlayed;
  // Keep the select mounted so it retains focus during navigation.
  const [pick, setPick] = useState(current);
  const [shown, setShown] = useState(current);
  if (shown !== current) {
    setShown(current);
    setPick(current);
  }
  const to = (key: string) => ({
    to: "/{-$locale}/player/$name/$game" as const,
    params: { name: page.username, game: page.game.key },
    search: search(key),
  });
  const preload = () => {
    for (const option of new Set([mostPlayed, options[0]])) {
      if (option && option.key !== current)
        void router.preloadRoute(to(option.key));
    }
  };

  return (
    <nav
      aria-label={t(SWITCHER_WORDS[kind].nav)}
      className={
        kind === "mode"
          ? cn(
              phoneTabs ? "min-w-0 grow basis-0" : "min-w-0 grow basis-48",
              desktopTabs && "md:basis-full",
            )
          : undefined
      }
    >
      {!phoneTabs && (
        // The form lets the select work before the page's scripts load.
        <form
          method="get"
          className={cn("flex items-center gap-3", desktopTabs && "md:hidden")}
        >
          {Object.entries(search(current ?? "")).map(
            ([key, value]) =>
              key !== kind &&
              value !== undefined && (
                <input key={key} type="hidden" name={key} value={value} />
              ),
          )}
          <label htmlFor={id} className="shrink-0 text-mc-1 text-mc-gray">
            {t(SWITCHER_WORDS[kind].select)}
          </label>
          <div className="relative min-w-0 grow md:max-w-sm">
            <select
              id={id}
              name={kind}
              value={pick ?? undefined}
              onFocus={preload}
              onPointerDown={preload}
              onChange={(event) => {
                setPick(event.target.value);
                void navigate({
                  ...to(event.target.value),
                  resetScroll: false,
                });
              }}
              className="h-11 w-full min-w-0 appearance-none truncate bg-blackify-800 ps-3 pe-10 text-mc-1.5 text-white focus-visible:focus-ring-inset"
            >
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.mostPlayed
                    ? t(
                        `${markWords(option.mostPlayed)}.${option.selected ? "optionSelected" : "option"}`,
                        { name: option.name },
                      )
                    : name(option)}
                </option>
              ))}
            </select>
            <Chevron className="pointer-events-none absolute end-2 top-1/2 size-6 -translate-y-1/2 rotate-90 text-mc-gray" />
          </div>
          <noscript>
            <button
              type="submit"
              className="h-11 shrink-0 bg-blackify-800 px-3 text-mc-1.5 text-white hover:bg-blackify-700 focus-visible:focus-ring-inset"
            >
              {t("game.go")}
            </button>
          </noscript>
        </form>
      )}
      {desktopTabs && (
        <ul
          className={cn(
            "md:flex md:flex-wrap md:gap-x-1 md:gap-y-2",
            phoneTabs ? "grid auto-cols-fr grid-flow-col gap-x-1" : "hidden",
          )}
        >
          {options.map((option) => (
            <li key={option.key} className="min-w-0">
              <Link
                {...to(option.key)}
                resetScroll={false}
                activeOptions={{ exact: true, includeSearch: true }}
                title={
                  option.mostPlayed &&
                  t(`${markWords(option.mostPlayed)}.${option.mostPlayed}`)
                }
                className="group flex h-full flex-col"
              >
                <Box className="grow text-mc-white/60 group-hover:text-mc-white group-aria-[current=page]:font-bold group-aria-[current=page]:text-mc-white content:flex content:min-h-11 content:items-center content:justify-center content:gap-2 content:px-2 content:py-1 content:text-center content:text-mc-1 content:text-balance md:content:justify-start md:content:px-3 md:content:py-0 md:content:text-start">
                  {option.mostPlayed && (
                    <span
                      aria-hidden
                      className="size-2 shrink-0 bg-mc-gold forced-color-adjust-none"
                    />
                  )}
                  <span className="min-w-0 wrap-break-word">
                    {name(option)}
                  </span>
                  {option.mostPlayed && (
                    <span className="sr-only">
                      {" "}
                      {t(`${markWords(option.mostPlayed)}.mark`)}
                    </span>
                  )}
                </Box>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {marked && desktopTabs && (
        <p
          aria-hidden
          className={cn(
            "mt-2 flex items-center gap-2 text-mc-1 text-mc-gray",
            !phoneTabs && "hidden md:flex",
          )}
        >
          <span className="size-2 shrink-0 bg-mc-gold forced-color-adjust-none" />
          {t(`${markWords(marked)}.line`)}
        </p>
      )}
    </nav>
  );
}

// Quest periods reset in New York, so both renders use that timezone.
function PeriodDates({ start, end }: NonNullable<GameFrame["window"]>) {
  const { t, i18n } = useTranslation();
  const format = new Intl.DateTimeFormat(i18n.language, {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    timeZone: "America/New_York",
  });
  return (
    <p className="text-mc-1 text-mc-gray">
      {t("game.window", {
        start: format.format(start),
        end: format.format(end),
      })}
    </p>
  );
}
