/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Background } from "~/components/ui/background";
import { Box } from "~/components/ui/box";
import { Discord } from "~/components/icons/discord";
import { InlineStat, StatCell } from "~/components/ui/stat";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { RefreshBar } from "./refresh-bar";
import { SignaturePanel } from "./signature-panel";
import { SkinBust } from "~/components/ui/skin";
import { Twitter } from "~/components/icons/twitter";
import { YouTube } from "~/components/icons/youtube";
import { cn } from "~/lib/util";
import { minigameXpBar } from "~/components/ui/progression";
import { orpc } from "~/lib/orpc";
import { playerPageQuery } from "./resolve";
import { refreshPlayer } from "./player-actions";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ComponentType } from "react";
import type { GameSummary, PlayerPage } from "@statsify/contract";

type Socials = PlayerPage["socials"];
type SocialKey = keyof Socials;

const SOCIAL_ICONS: Partial<
  Record<SocialKey, ComponentType<{ className?: string }>>
> = {
  discord: Discord,
  twitter: Twitter,
  youtube: YouTube,
};

// A stat missing here stays §f, as on the bot's cards.
const GREEN = "text-mc-green";
const GOLD = "text-mc-gold";

const ROW_COLORS: Record<string, string> = {
  wins: GREEN,
  overallWins: GREEN,
  murdererWins: GREEN,
  detectiveWins: GREEN,
  kills: GREEN,
  finalKills: GREEN,
  bedsBroken: GREEN,
  witherKills: GREEN,
  zombieKills: GREEN,
  headshotKills: GREEN,
  headshots: GREEN,
  mostVampireKills: GREEN,
  deaths: "text-mc-red",
  kdr: GOLD,
  fkdr: GOLD,
  wlr: GOLD,
  score: GOLD,
  shotAccuracy: GOLD,
  coins: GOLD,
  gold: GOLD,
  bestWinstreak: "text-mc-yellow",
  goldTrophies: "text-[#ffd700]",
  silverTrophies: "text-[#c0c0c0]",
  bronzeTrophies: "text-[#cd7f32]",
};

export function PlayerView({ page }: { page: PlayerPage }) {
  const queryClient = useQueryClient();

  const refresh = async (token: string | undefined) => {
    const result = await refreshPlayer({ data: { uuid: page.uuid, token } });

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

  return (
    <div className="relative grow">
      <Background
        background="general"
        priority
        className="h-full"
        mask="linear-gradient(rgb(255 255 255) 30%, rgb(0 0 0 / 0) 95%)"
      />
      <div className="absolute h-full w-full bg-[rgb(17_17_17_/0.7)] -z-10" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[3fr_2fr]">
          <NametagPanel page={page} className="lg:col-start-1 lg:row-start-1" />
          <RefreshBar
            updatedAt={page.updatedAt}
            expiresAt={page.expiresAt}
            refresh={refresh}
            className="mb-2 lg:col-span-2 lg:row-start-3 lg:mt-2 lg:mb-0"
          />
          <NetworkLevelPanel
            level={page.level}
            className="lg:col-start-2 lg:row-start-1"
          />
          <OverviewPanel
            overview={page.overview}
            className="lg:col-start-1 lg:row-start-2"
          />
          <LoginPanel
            status={page.status}
            className="lg:col-start-2 lg:row-start-2"
          />
        </div>
        <GameGrid games={page.games} />
        <SignaturePanel page={page} />
      </div>
    </div>
  );
}

function NametagPanel({
  page,
  className,
}: {
  page: PlayerPage;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <Box
      className={cn(
        "content:flex content:h-full content:items-center content:gap-4",
        className,
      )}
    >
      <SkinBust
        uuid={page.uuid}
        className="h-24 w-16 shrink-0 sm:h-40 sm:w-28"
      />
      <div className="flex min-w-0 grow flex-col gap-3">
        <p className="wrap-break-word text-mc-2">
          <MinecraftText>{page.displayName}</MinecraftText>
          {page.guild?.tagFormatted && (
            <>
              {" "}
              <MinecraftText>{page.guild.tagFormatted}</MinecraftText>
            </>
          )}
        </p>
        <dl className="flex flex-col gap-1">
          {page.guild && (
            <InlineStat
              label={t("default:stats.guild.guild")}
              value={page.guild.name}
              color="text-mc-dark-green"
            />
          )}
        </dl>
        <SocialLinks socials={page.socials} />
      </div>
    </Box>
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
  const entries = (
    Object.entries(socials) as [SocialKey, string | undefined][]
  ).filter((entry): entry is [SocialKey, string] => !!entry[1]);

  if (entries.length === 0) return null;

  return (
    <ul className="flex min-w-0 max-w-full flex-wrap gap-x-4">
      {entries.map(([key, value]) => {
        const Icon = SOCIAL_ICONS[key];
        const href = socialHref(value);
        const content = (
          <>
            {Icon ? (
              <Icon className="size-5 shrink-0" />
            ) : (
              <span className="text-mc-1 text-mc-gray capitalize">{key}</span>
            )}
            <span className="max-w-40 truncate">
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
  className,
}: {
  level: PlayerPage["level"];
  className?: string;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();
  const current = Math.floor(level.level);

  return (
    <Box
      className={cn(
        "content:flex content:h-full content:flex-col content:items-center content:justify-center content:gap-3",
        className,
      )}
    >
      <dl>
        <StatCell
          label={t("default:stats.networkLevel")}
          value={n(level.level)}
          color="text-mc-gold"
        />
      </dl>
      <MinecraftText className="text-mc-1.5">{`§6${n(current)} ${minigameXpBar(level.percent)} §6${n(current + 1)}`}</MinecraftText>
      <dl className="flex flex-wrap justify-center gap-x-6 gap-y-1">
        <InlineStat
          label={t("default:stats.exp")}
          value={
            <>
              <span className="text-mc-aqua">{n(level.current)}</span>/
              <span className="text-mc-green">{n(level.max)}</span>
            </>
          }
        />
        <InlineStat
          label={t("player.multiplier")}
          value={`x${n(level.multiplier)}`}
          color="text-mc-gold"
        />
      </dl>
    </Box>
  );
}

function OverviewPanel({
  overview,
  className,
}: {
  overview: PlayerPage["overview"];
  className?: string;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  const cells: [label: string, value: number, color: string][] = [
    [
      t("default:stats.achievementPoints"),
      overview.achievementPoints,
      "text-mc-gold",
    ],
    [t("default:stats.karma"), overview.karma, "text-mc-pink"],
    [t("default:stats.quests"), overview.quests, "text-mc-green"],
    [t("default:stats.challenges"), overview.challenges, "text-mc-green"],
    [
      t("default:stats.rewardStreak"),
      overview.currentRewardStreak,
      "text-mc-pink",
    ],
    [t("player.highestStreak"), overview.highestRewardStreak, "text-mc-pink"],
    [t("default:stats.giftsSent"), overview.giftsSent, "text-mc-dark-purple"],
    [
      t("default:stats.ranksGifted"),
      overview.ranksGifted,
      "text-mc-dark-purple",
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

  return (
    <Box className={cn("content:h-full", className)}>
      <dl className="grid h-full grid-cols-2 content-center gap-x-2 gap-y-4 sm:grid-cols-4 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
        {cells.map(([label, value, color]) => (
          <StatCell key={label} label={label} value={n(value)} color={color} />
        ))}
      </dl>
    </Box>
  );
}

function LoginPanel({
  status,
  className,
}: {
  status: PlayerPage["status"];
  className?: string;
}) {
  const { t, i18n } = useTranslation();

  // The card's `LL/dd/yy, hh:mm a`, in UTC on both server and browser so the
  // HTML hydrates without a mismatch.
  const format = new Intl.DateTimeFormat(i18n.language, {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  const date = (ms: number) =>
    ms > 0 ? `${format.format(ms)} UTC` : t("player.na");

  return (
    <Box
      className={cn(
        "content:flex content:h-full content:flex-col content:justify-center",
        className,
      )}
    >
      <dl className="flex flex-col gap-2">
        <InlineStat
          label={t("default:stats.status")}
          value={
            status.online
              ? t("default:stats.online")
              : t("default:stats.offline")
          }
          color={status.online ? "text-mc-green" : "text-mc-red"}
        />
        <InlineStat
          label={t("default:stats.firstLogin")}
          value={date(status.firstLogin)}
          color="text-mc-dark-aqua"
        />
        <InlineStat
          label={t("default:stats.lastLogin")}
          value={date(status.lastLogin)}
          color="text-mc-dark-aqua"
        />
        <InlineStat
          label={t("default:stats.lastGame")}
          value={
            status.lastGame ? (
              <MinecraftText>{status.lastGame.name}</MinecraftText>
            ) : (
              t("player.na")
            )
          }
        />
      </dl>
    </Box>
  );
}

function GameGrid({ games }: { games: GameSummary[] }) {
  const { t } = useTranslation();

  if (games.length === 0)
    return (
      <p className="text-mc-1.5 text-mc-gray text-center">
        {t("player.noGames")}
      </p>
    );

  // Two 32 px cells side by side need about 300 px, so columns are added only
  // when every panel keeps that width.
  return (
    <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {games.map((game) => (
        <li key={game.id}>
          <GamePanel game={game} />
        </li>
      ))}
    </ul>
  );
}

function GamePanel({ game }: { game: GameSummary }) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  return (
    <Box
      className="h-full"
      title={
        <MinecraftText className="text-mc-1.5">{`§l${game.name}${game.level ? `§r ${game.level}` : ""}`}</MinecraftText>
      }
    >
      <dl className="grid grid-cols-2 gap-x-2 gap-y-4">
        {game.rows.map((row) => (
          <StatCell
            key={row.key}
            label={t(`default:stats.${row.key}`)}
            value={
              typeof row.value === "number" ? (
                <>
                  {n(row.value)}
                  {row.suffix}
                </>
              ) : (
                <MinecraftText>{row.value}</MinecraftText>
              )
            }
            color={ROW_COLORS[row.key]}
          />
        ))}
      </dl>
    </Box>
  );
}
