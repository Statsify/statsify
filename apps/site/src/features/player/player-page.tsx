/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PageBackground } from "~/components/ui/background";
import { BOX_GAP, Box, CELL, HEADING_BOX, StatBox } from "~/components/ui/box";
import { ClockScript } from "~/lib/clock";
import { Discord } from "~/components/icons/discord";
import { Forums } from "~/components/icons/forums";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { GameNav } from "~/features/game/game-nav";
import { type GameScope, gameLink } from "~/features/game/game-data";
import { Hint, Spoken } from "~/components/ui/hint";
import { Instagram } from "~/components/icons/instagram";
import { IMAGE_VARIANTS } from "@statsify/profiles/protocol";
import {
  Hidden,
  InlineStat,
  LeaderboardLink,
  SNAP_LARGE,
  STAT_LINK,
  StatCell,
  StatNumber,
  useStatName,
} from "~/components/ui/stat";
import { Link } from "@tanstack/react-router";
import {
  MinecraftText,
  getColorStyle,
  nameColor,
} from "~/components/ui/minecraft-text";
import { MiniHeader } from "./mini-header";
import { PanelToggle, SharePanel, useRevealOnOpen } from "./share-panel";
import { LoginDate } from "./login-date";
import {
  RefreshButton,
  SharedRefreshBar,
  savedDate,
  useNow,
  useRefresh,
} from "./refresh-bar";
import { SignaturePanel } from "./signature-panel";
import { SkinBust, SkinHead } from "~/components/ui/skin";
import { TikTok } from "~/components/icons/tiktok";
import { Twitch } from "~/components/icons/twitch";
import { Twitter } from "~/components/icons/twitter";
import { YouTube } from "~/components/icons/youtube";
import { cn } from "~/lib/util";
import { minigameXpBar } from "~/components/ui/progression";
import { orpc } from "~/lib/orpc";
import { playerPageQuery } from "./resolve";
import { refreshPlayer } from "./player-actions";
import { relativeTime } from "~/i18n/format";
import { addRecentPlayer } from "./recent";
import { useExactNumber, useNumberFormat } from "~/i18n/use-number-format";
import { useQueryClient } from "@tanstack/react-query";
import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LABEL_NAMESPACES } from "~/i18n/i18n";
import { isUuid } from "@statsify/util/util";
import type { ComponentType, ReactNode, Ref } from "react";
import type { GameSummary, PlayerPage } from "@statsify/contract";
import type { AutoUpdate } from "@statsify/contract/refresh";

// Its own chunk, fetched when a pointer or the keyboard reaches the Skin
// button, or else when the panel opens.
const loadSkinPanel = () => import("./skin-viewer");
const SkinPanel = lazy(() =>
  loadSkinPanel().then(({ SkinPanel }) => ({ default: SkinPanel })),
);

type Socials = PlayerPage["socials"];
type SocialKey = keyof Socials;

const SOCIAL_ICONS: Record<SocialKey, ComponentType<{ className?: string }>> = {
  discord: Discord,
  forums: Forums,
  instagram: Instagram,
  tiktok: TikTok,
  twitch: Twitch,
  twitter: Twitter,
  youtube: YouTube,
};

export function PlayerView({
  page,
  fetchedAt,
}: {
  page: PlayerPage;
  fetchedAt: number;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const nametag = useRef<HTMLDivElement>(null);
  const shareId = useId();
  const skinId = useId();
  const [sharing, setSharing] = useState(false);
  const [skin, setSkin] = useState(false);
  const navGames = page.games.map(({ page: key, id, name }) => ({
    key,
    id,
    name,
    played: true,
  }));

  useEffect(
    () =>
      addRecentPlayer({
        uuid: page.uuid,
        name: page.username,
        color: nameColor(page.displayName),
      }),
    [page.uuid, page.username, page.displayName],
  );

  const refresh = async (
    deadline: AbortSignal,
    auto: AutoUpdate | undefined,
    token: string | undefined,
  ) => {
    const result = await refreshPlayer({
      data: { uuid: page.uuid, auto, token },
      signal: deadline,
    });

    if (result.ok) {
      await queryClient.invalidateQueries({
        queryKey: orpc.player.key({ input: { uuid: page.uuid } }),
        refetchType: "none",
      });
      queryClient.setQueryData(
        playerPageQuery(page.uuid).queryKey,
        result.data,
      );
    }

    return result;
  };
  const pageRefresh = useRefresh({
    updatedAt: page.updatedAt,
    expiresAt: page.expiresAt,
    refresh,
    auto: true,
  });

  return (
    <div className="relative grow">
      <PageBackground background="general" />
      <MiniHeader
        watch={nametag}
        uuid={page.uuid}
        name={page.displayName}
        action={<RefreshButton refresh={pageRefresh} />}
      />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div
          className={cn(
            "grid grid-cols-1 md:grid-cols-[auto_1fr] xl:grid-cols-[fit-content(50%)_1fr]",
            BOX_GAP,
          )}
        >
          <NametagPanel
            ref={nametag}
            page={page}
            fetchedAt={fetchedAt}
            actions={
              <>
                <PanelToggle
                  open={sharing}
                  controls={shareId}
                  onToggle={() => setSharing(!sharing)}
                  size="text-mc-1.5"
                >
                  {t("player.share.open")}
                </PanelToggle>
                <PanelToggle
                  open={skin}
                  controls={skinId}
                  onToggle={() => setSkin(!skin)}
                  size="text-mc-1.5"
                  // A chunk that fails here fails again when the panel opens,
                  // which shows the error.
                  onIntent={() => loadSkinPanel().catch(() => undefined)}
                >
                  {t("player.skin.open")}
                </PanelToggle>
              </>
            }
            refresh={
              <SharedRefreshBar
                refresh={pageRefresh}
                className="justify-center"
              />
            }
            // Fits the refresh row's widest state, so the column never shrinks.
            className="md:col-span-full md:row-start-1 xl:col-span-1 xl:min-w-104"
          />
          {/* From `xl` the nametag's column is too narrow for the facts'
              values. */}
          <PlayerFacts
            page={page}
            fetchedAt={fetchedAt}
            className="hidden xl:col-span-full xl:row-start-3 xl:grid xl:grid-cols-3 xl:[&>:last-child:nth-child(3n+1)]:col-span-3 xl:[&>:last-child:nth-child(3n+2)]:col-span-2"
          />
          <NetworkLevelPanel
            level={page.level}
            username={page.username}
            className="md:col-start-1 md:row-start-2"
          />
          <OverviewPanel
            overview={page.overview}
            username={page.username}
            className="md:col-start-2 md:row-start-2 xl:row-span-2 xl:row-start-1"
          />
        </div>
        {sharing && (
          <SharePanel
            id={shareId}
            name={page.username}
            card={{
              src: `/og/${page.uuid}.png?v=${page.updatedAt}`,
              ...IMAGE_VARIANTS.og,
            }}
            file={`${page.username}.png`}
            uuid={page.uuid}
          />
        )}
        {skin && (
          <Suspense fallback={<SkinPanelFrame id={skinId} />}>
            <SkinPanel id={skinId} uuid={page.uuid} name={page.username} />
          </Suspense>
        )}
        {page.games.length > 0 && (
          <div className="relative md:hidden">
            <GameNav
              games={navGames}
              scope={{ kind: "player", name: page.username }}
              wide
            />
          </div>
        )}
        <GameGrid
          games={page.games}
          scope={{ kind: "player", name: page.username }}
        />
        <SignaturePanel page={page} />
      </div>
    </div>
  );
}

/**
 * A player's page while its data loads, past `DELAY_MS`: the name the link had
 * and the head a search showed for it,
 * where the nametag goes, so picking a player answers at once. A UUID in the
 * URL has no name or head to show yet.
 */
export function PlayerShell({ name }: { name: string }) {
  const { t } = useTranslation();
  const known = !isUuid(name);

  return (
    <div className="relative grow" aria-busy>
      <PageBackground background="general" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div
          className={cn(
            "grid grid-cols-[auto_minmax(0,1fr)] md:w-fit md:min-w-sm",
            BOX_GAP,
          )}
        >
          <Box className="content:flex content:items-center content:justify-center content:p-3">
            <div className="flex h-24 w-16 items-center justify-center sm:h-40 sm:w-28">
              {known && (
                <SkinHead
                  name={name}
                  size={64}
                  className="drop-shadow-mc-4 text-mc-black"
                />
              )}
            </div>
          </Box>
          <Box className="content:flex content:items-center content:justify-center content:p-3 content:text-center">
            <h1 className="mc-crisp max-w-full wrap-break-word text-mc-2 text-mc-gray">
              {known ? name : t("nav.loading")}
            </h1>
          </Box>
        </div>
      </div>
    </div>
  );
}

function SkinPanelFrame({ id }: { id: string }) {
  const { t } = useTranslation();
  useRevealOnOpen(id);

  return (
    <Box
      id={id}
      title={<h2 className="mc-crisp text-mc-1.5">{t("player.skin.title")}</h2>}
      className="content:flex content:flex-col content:gap-4"
    >
      <div className="h-80 w-64 self-center" />
    </Box>
  );
}

function NametagPanel({
  page,
  fetchedAt,
  actions,
  refresh,
  className,
  ref,
}: {
  page: PlayerPage;
  fetchedAt: number;
  actions: ReactNode;
  refresh: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  // From `xl` the facts leave this grid, so the skin spans one row there.
  return (
    <div
      ref={ref}
      className={cn("grid grid-cols-[auto_minmax(0,1fr)]", BOX_GAP, className)}
    >
      <Box className="md:row-span-2 xl:row-span-1 content:flex content:items-center content:justify-center content:p-3">
        <SkinBust
          uuid={page.uuid}
          className="h-24 w-16 shrink-0 sm:h-40 sm:w-28"
        />
      </Box>
      <Box className="content:flex content:flex-col content:items-center content:justify-center content:gap-2 content:p-3 content:text-center">
        <h1 className="mc-crisp max-w-full wrap-break-word text-mc-2">
          <MinecraftText>{page.displayName}</MinecraftText>
          {page.guild?.tagFormatted && (
            <>
              {" "}
              <Link
                to="/{-$locale}/guild/$name"
                params={{ name: page.guild.name }}
                className="hover:underline"
              >
                <MinecraftText>{page.guild.tagFormatted}</MinecraftText>
              </Link>
            </>
          )}
        </h1>
        <div className="flex max-w-full flex-wrap items-center justify-center gap-x-4">
          <SocialLinks socials={page.socials} />
          {/* One item, so the buttons wrap under the socials together rather
              than one at a time */}
          <div className="flex max-w-full flex-wrap items-center justify-center gap-x-4">
            {actions}
          </div>
        </div>
        <div className="flex max-w-full flex-wrap items-center justify-center">
          {refresh}
        </div>
      </Box>
      <PlayerFacts
        page={page}
        fetchedAt={fetchedAt}
        className="col-span-full md:col-span-1 md:col-start-2 xl:hidden"
      />
    </div>
  );
}

function getLinkHandle(href: string): string {
  const path = href
    .replace(/^https?:\/\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  const handle = path.slice(path.lastIndexOf("/") + 1);
  return handle.replace(/^@/, "") || href;
}

function socialHref(value: string): string | undefined {
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[\w.-]+\.[a-z]{2,}(?:\/|$)/i.test(value)) return `https://${value}`;
  return undefined;
}

function SocialLinks({ socials }: { socials: Socials }) {
  const { t } = useTranslation();
  const entries = (
    Object.entries(socials) as [SocialKey, string | undefined][]
  ).filter((entry): entry is [SocialKey, string] => !!entry[1]);

  if (entries.length === 0) return null;

  return (
    <ul className="flex min-w-0 max-w-full flex-wrap justify-center gap-x-4">
      {entries.map(([key, value]) => {
        const Icon = SOCIAL_ICONS[key];
        const href = socialHref(value);
        const content = (
          <>
            <Icon className="size-5 shrink-0" />
            <span className="sr-only">{t(`player.socials.${key}`)}</span>
            <span className="mc-crisp max-w-40 truncate">
              {href ? getLinkHandle(href) : value}
            </span>
          </>
        );

        return (
          <li key={key} className="min-w-0">
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                className="flex min-h-11 items-center gap-2 text-mc-1.5 hover:underline"
              >
                {content}
              </a>
            ) : (
              <span className="flex min-h-11 items-center gap-2 text-mc-1.5">
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function NetworkLevelPanel({
  level,
  username,
  className,
}: {
  level: PlayerPage["level"];
  username: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();
  const statName = useStatName();
  const current = Math.floor(level.level);
  const bar = (
    <MinecraftText className="mc-crisp text-mc-1.5">{`§6${n(current)} ${minigameXpBar(level.percent)} §6${n(current + 1)}`}</MinecraftText>
  );

  return (
    <Box
      className={cn(
        "content:flex content:h-full content:flex-col content:items-center content:justify-center content:gap-3",
        className,
      )}
    >
      <dl>
        <StatCell
          crispValue={false}
          label={t("default:stats.networkLevel")}
          value={
            <LeaderboardLink
              field="stats.general.networkExp"
              username={username}
              stat={t("default:stats.networkLevel")}
            >
              {n(level.level)}
            </LeaderboardLink>
          }
          color="text-mc-gold"
          large
          className="relative"
        />
      </dl>
      <span className={SNAP_LARGE}>{bar}</span>
      <dl className="flex flex-wrap justify-center gap-x-6 gap-y-1">
        <InlineStat
          label={
            <Hint full={statName("stats.exp")}>{t("default:stats.exp")}</Hint>
          }
          value={
            <>
              <span className="text-mc-aqua">
                <StatNumber value={level.current} />
              </span>
              /
              <span className="text-mc-green">
                <StatNumber value={level.max} />
              </span>
            </>
          }
          large
        />
        <InlineStat
          label={t("player.multiplier")}
          value={`x${n(level.multiplier)}`}
          color="text-mc-gold"
          large
        />
      </dl>
    </Box>
  );
}

type OverviewLink = { page: string } | { board: string };

function OverviewValue({
  label,
  value,
  username,
  link,
}: {
  label: string;
  value: number;
  username: string;
  link?: OverviewLink;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();
  const exact = useExactNumber();

  if (!link) return <StatNumber value={value} />;

  const full = exact(value);

  if ("page" in link) {
    return (
      <Link
        to="/{-$locale}/player/$name/$game"
        params={{ name: username, game: link.page }}
        className={STAT_LINK}
      >
        <span className="mc-crisp">
          <Spoken full={full}>{n(value)}</Spoken>
        </span>
        <span className="sr-only"> {t("player.page", { name: label })}</span>
      </Link>
    );
  }

  return (
    <LeaderboardLink
      field={`stats.general.${link.board}`}
      username={username}
      stat={label}
      exact={full}
    >
      <Spoken full={full}>{n(value)}</Spoken>
    </LeaderboardLink>
  );
}

function OverviewPanel({
  overview,
  username,
  className,
}: {
  overview: PlayerPage["overview"];
  username: string;
  className?: string;
}) {
  const { t } = useTranslation();

  const cells: [
    label: string,
    value: number,
    color: string,
    link?: OverviewLink,
  ][] = [
    [
      t("default:stats.achievementPoints"),
      overview.achievementPoints,
      "text-mc-gold",
      { board: "achievementPoints" },
    ],
    [
      t("default:stats.karma"),
      overview.karma,
      "text-mc-pink",
      { board: "karma" },
    ],
    [
      t("default:stats.quests"),
      overview.quests,
      "text-mc-green",
      { page: "quests" },
    ],
    [
      t("default:stats.challenges"),
      overview.challenges,
      "text-mc-green",
      { page: "challenges" },
    ],
    [
      t("default:stats.rewardStreak"),
      overview.currentRewardStreak,
      "text-mc-pink",
      { board: "currentRewardStreak" },
    ],
    [
      t("player.highestStreak"),
      overview.highestRewardStreak,
      "text-mc-pink",
      { board: "highestRewardStreak" },
    ],
    [
      t("default:stats.giftsSent"),
      overview.giftsSent,
      "text-mc-dark-purple",
      { board: "giftsSent" },
    ],
    [
      t("default:stats.ranksGifted"),
      overview.ranksGifted,
      "text-mc-dark-purple",
      { board: "ranksGifted" },
    ],
  ];

  // The GEXP labels nest `$t(stats.guild.…)`, which a `default:` prefix breaks.
  if (overview.guildMember) {
    const { questParticipation, daily, weekly } = overview.guildMember;
    cells.push(
      [
        t("stats.guild.quests", { ns: "default" }),
        questParticipation,
        "text-mc-dark-green",
      ],
      [
        t("stats.guild.daily-gexp", { ns: "default" }),
        daily,
        "text-mc-dark-green",
      ],
      [
        t("stats.guild.weekly-gexp", { ns: "default" }),
        weekly,
        "text-mc-dark-green",
      ],
    );
  }

  // The columns keep their space when the nametag gets wider.
  return (
    <div
      className={cn(
        "grid grid-cols-snap-2 sm:grid-cols-snap-4 max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(4n+3)]:col-span-2",
        BOX_GAP,
        className,
      )}
    >
      {cells.map(([label, value, color, link]) => (
        <StatBox key={label}>
          <StatCell
            label={label}
            crispValue={!link}
            value={
              <OverviewValue
                label={label}
                value={value}
                username={username}
                link={link}
              />
            }
            color={color}
            large
            // Centered, not at the foot: the nametag can stretch these boxes,
            // and the room would all sit above the value
            className={cn("grow justify-center", link && "relative")}
          />
        </StatBox>
      ))}
    </div>
  );
}

function PlayerFacts({
  page: { guild, status, games, username, updatedAt, expiresAt, session },
  fetchedAt,
  className,
}: {
  page: PlayerPage;
  fetchedAt: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const lastGame = status.lastGame && (
    <MinecraftText>{status.lastGame.name}</MinecraftText>
  );
  const lastGamePage = games.find(
    (game) => game.id === status.lastGame?.id,
  )?.page;

  return (
    <div
      className={cn(
        "grid grid-cols-1 sm:grid-cols-2 sm:max-xl:[&>:last-child:nth-child(odd)]:col-span-2",
        BOX_GAP,
        className,
      )}
    >
      {guild && (
        <Fact>
          <InlineStat
            label={t("default:stats.guild.guild")}
            crispValue={false}
            value={
              <Link
                to="/{-$locale}/guild/$name"
                params={{ name: guild.name }}
                className={cn(STAT_LINK, "after:inset-0")}
              >
                <span className="mc-crisp">{guild.name}</span>
              </Link>
            }
            color="text-mc-dark-green"
            large
          />
        </Fact>
      )}
      <Fact>
        {status.statusHidden ? (
          <InlineStat
            label={t("default:stats.status")}
            value={<HiddenStatus />}
            color="text-mc-gray"
            large
          />
        ) : (
          <InlineStat
            label={t("default:stats.status")}
            value={
              status.online ? (
                <OnlineStatus
                  fetchedAt={fetchedAt}
                  updatedAt={updatedAt}
                  expiresAt={expiresAt}
                />
              ) : (
                t("default:stats.offline")
              )
            }
            color={status.online ? "text-mc-green" : "text-mc-red"}
            large
          />
        )}
      </Fact>
      <Fact>
        <InlineStat
          label={t("default:stats.firstLogin")}
          value={<LoginDate ms={status.firstLogin} />}
          color="text-mc-dark-aqua"
          large
        />
      </Fact>
      <Fact>
        <InlineStat
          label={t("default:stats.lastLogin")}
          value={<LoginDate ms={status.lastLogin} />}
          color="text-mc-dark-aqua"
          large
        />
      </Fact>
      <Fact>
        <InlineStat
          label={t("default:stats.logoutTime")}
          value={<LoginDate ms={status.lastLogout} />}
          color="text-mc-dark-aqua"
          large
        />
      </Fact>
      <Fact>
        <InlineStat
          label={t("default:stats.lastGame")}
          crispValue={!lastGame || !lastGamePage}
          value={
            lastGame && lastGamePage ? (
              // Over the whole box: the box, not the value's clip, holds its
              // ::after.
              <Link
                to="/{-$locale}/player/$name/$game"
                params={{ name: username, game: lastGamePage }}
                className={cn(STAT_LINK, "after:inset-0")}
              >
                <span className="mc-crisp">{lastGame}</span>
              </Link>
            ) : (
              (lastGame ?? t("player.na"))
            )
          }
          large
        />
      </Fact>
      {session && (
        <Fact>
          <InlineStat
            label={t("session.title")}
            crispValue={false}
            value={
              <Link
                to="/{-$locale}/player/$name/session"
                params={{ name: username }}
                className={cn(STAT_LINK, "after:inset-0")}
              >
                <span className="mc-crisp">
                  <LoginDate ms={session.start} linked />
                </span>
              </Link>
            }
            color="text-mc-dark-aqua"
            large
          />
        </Fact>
      )}
    </div>
  );
}

// A `<dl>` can't hold the Box's wrappers, so it sits inside.
function Fact({ children }: { children: ReactNode }) {
  return (
    <Box className={CELL}>
      <dl className="min-w-0">{children}</dl>
    </Box>
  );
}

// The HTML has the server's clock, which `ClockScript` replaces before first
// paint.
function OnlineStatus({
  fetchedAt,
  updatedAt,
  expiresAt,
}: {
  fetchedAt: number;
  updatedAt: number;
  expiresAt: number;
}) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const id = useId();
  const clock = now ?? fetchedAt;
  const online = t("default:stats.online");
  const ago =
    clock < expiresAt
      ? undefined
      : relativeTime(updatedAt, clock, i18n.language, { style: "narrow" });
  const date =
    now === undefined || ago === undefined
      ? undefined
      : savedDate(updatedAt, i18n.language);

  return (
    <>
      <Hint full={date} spoken={date && `${online} · ${ago}, ${date}`}>
        {online}
        <span id={id} className="text-mc-gray" suppressHydrationWarning>
          {ago ? ` · ${ago}` : ""}
        </span>
      </Hint>
      <ClockScript
        run="status"
        args={{ id, updatedAt, expiresAt, locale: i18n.language }}
      />
    </>
  );
}

function HiddenStatus() {
  const { t } = useTranslation();
  const hidden = t("default:stats.hidden");
  const hint = t("player.statusHidden");

  return (
    <Hint full={hint} spoken={`${hidden}. ${hint}`}>
      {hidden}
    </Hint>
  );
}

// Each column needs room for two 32 px cells side by side.
const GAME_COLUMNS =
  "md:grid-cols-snap-2 lg:grid-cols-snap-3 xl:grid-cols-snap-4";

// A lone session game still takes half the row.
const SESSION_COLUMNS = [
  "",
  "md:grid-cols-snap-2",
  "md:grid-cols-snap-2",
  "md:grid-cols-snap-2 lg:grid-cols-snap-3",
  GAME_COLUMNS,
];

type PlayerGameScope = Extract<GameScope, { name: string }>;

export function GameGrid({
  games,
  scope,
}: {
  games: GameSummary[];
  scope: PlayerGameScope;
}) {
  const { t } = useTranslation();
  const session = scope.kind === "session";

  if (games.length === 0) {
    return (
      <p className="mc-crisp text-mc-1.5 text-mc-gray text-center">
        {t(session ? "session.noGames" : "player.noGames", {
          name: scope.name,
        })}
      </p>
    );
  }

  return (
    <ul
      className={cn(
        "grid grid-cols-1",
        session
          ? SESSION_COLUMNS[Math.min(games.length, SESSION_COLUMNS.length - 1)]
          : GAME_COLUMNS,
        BOX_GAP,
      )}
    >
      {games.map((game) => (
        <li key={game.id}>
          <GamePanel game={game} scope={scope} />
        </li>
      ))}
    </ul>
  );
}

function GamePanel({
  game,
  scope,
}: {
  game: GameSummary;
  scope: PlayerGameScope;
}) {
  const { t } = useTranslation();
  const exact = useExactNumber();
  const statName = useStatName();
  const title = (
    <MinecraftText className="mc-crisp text-mc-1.5">{`§l${game.name}${game.level ? `§r ${game.level}` : ""}`}</MinecraftText>
  );

  return (
    <div className={cn("grid grid-cols-snap-2 content-start", BOX_GAP)}>
      <Box className={HEADING_BOX}>
        <h2>
          {/* The box clips the focus ring past its edge. */}
          <Link
            {...gameLink(scope, game.page)}
            className={cn(STAT_LINK, "after:inset-0")}
          >
            {hasGameIcon(game.id) && (
              <span
                aria-hidden
                className="me-2 inline-block size-6 align-middle"
              >
                <GameIcon game={game.id} />
              </span>
            )}
            {title}
            <span aria-hidden className="mc-crisp text-mc-1.5 text-mc-gray">
              {" "}
              »
            </span>
          </Link>
        </h2>
      </Box>
      {game.rows.map((row, index) => {
        const label = t(`stats.${row.key}`, { ns: LABEL_NAMESPACES });
        const full = statName(`stats.${row.key}`);
        const exactValue =
          typeof row.value === "number" ? exact(row.value) : undefined;
        // Under a link, the link owns the tap and shows the full form.
        const Short = row.leaderboard ? Spoken : Hint;
        const value = <PanelValue row={row} exact={exactValue} />;
        const { className, style } = getColorStyle(row.color);

        // An odd last box spans the row, centered, rather than leaving a hole
        // beside it.
        return (
          <StatBox
            key={row.key}
            className={cn(
              index === game.rows.length - 1 && index % 2 === 0 && "col-span-2",
            )}
          >
            <StatCell
              crispValue={!row.leaderboard}
              label={
                row.name === undefined ? (
                  <Short full={full}>{label}</Short>
                ) : (
                  <MinecraftText>{`${row.color}${row.name}`}</MinecraftText>
                )
              }
              value={
                row.leaderboard ? (
                  <LeaderboardLink
                    field={row.leaderboard}
                    username={scope.name}
                    stat={label}
                    full={full}
                    exact={exactValue}
                  >
                    {value}
                  </LeaderboardLink>
                ) : (
                  value
                )
              }
              color={className}
              style={style}
              className={cn("grow", row.leaderboard && "relative")}
            />
          </StatBox>
        );
      })}
    </div>
  );
}

function PanelValue({
  row,
  exact,
}: {
  row: GameSummary["rows"][number];
  exact?: string;
}) {
  const n = useNumberFormat();
  const Short = row.leaderboard ? Spoken : Hint;

  if (row.hidden) return <Hidden />;
  if (typeof row.value === "number")
    return (
      <>
        <Short full={exact}>{n(row.value)}</Short>
        {row.suffix}
      </>
    );
  // Text the API formatted takes the stat's color, unless it brings its own
  // (Layers' 74/100).
  return <MinecraftText>{`${row.color}${row.value}`}</MinecraftText>;
}
