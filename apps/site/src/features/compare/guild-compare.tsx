/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, HEADING_BOX } from "~/components/ui/box";
import { CompareSection, type Pair, type Sides } from "./compare-section";
import { GUILD_GEXP_SECTIONS } from "~/features/guild/guild-data";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { Link } from "@tanstack/react-router";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { PageBackground } from "~/components/ui/background";
import { cn } from "~/lib/util";
import { getUtcDateFormat } from "~/i18n/format";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";
import type { GuildPage, StatCell as Stat } from "@statsify/contract";

const MAX_MEMBERS = 125;

function getGuildPairs(
  a: GuildPage,
  b: GuildPage,
  date: Intl.DateTimeFormat,
): { title?: string; pairs: Pair[] }[] {
  const pair = (
    cell: (guild: GuildPage) => Omit<Stat, "leaderboard">,
  ): Pair => ({
    a: { ...cell(a), leaderboard: null },
    b: { ...cell(b), leaderboard: null },
  });

  const summary = [
    pair((guild) => ({
      key: "level",
      label: "stats.guild.level",
      color: guild.tagColor,
      value: guild.level,
    })),
    pair((guild) => ({
      key: "members",
      label: "stats.guild.members",
      color: "§9",
      value: guild.memberCount,
      of: MAX_MEMBERS,
    })),
    pair((guild) => ({
      key: "exp",
      label: "stats.guild.gexp",
      color: "§2",
      value: guild.exp,
    })),
    pair((guild) => ({
      key: "createdAt",
      label: "stats.guild.createdOn",
      color: "§3",
      value: date.format(guild.createdAt),
    })),
  ];

  if (a.master && b.master) {
    const master = {
      key: "master",
      label: "stats.guild.guildMaster",
      color: "§b",
      leaderboard: null,
    };
    summary.push({
      a: { ...master, value: a.master },
      b: { ...master, value: b.master },
    });
  }

  return [
    { pairs: summary },
    ...GUILD_GEXP_SECTIONS.map(({ title, periods }) => ({
      title,
      pairs: periods.map(({ key, label }) =>
        pair((guild) => ({ key, label, color: "§2", value: guild[key] })),
      ),
    })),
  ];
}

type GexpRow = {
  key: string;
  label: string;
  firstExp: number;
  secondExp: number;
};

function getHistoryRows(
  a: GuildPage,
  b: GuildPage,
  date: Intl.DateTimeFormat,
): GexpRow[] {
  const days = new Map(b.history.map(({ day, exp }) => [day, exp]));
  const rows: GexpRow[] = [];
  for (const { day, exp } of a.history) {
    const secondExp = days.get(day);
    if (secondExp === undefined) continue;
    rows.push({
      key: day,
      label: date.format(Date.parse(day)),
      firstExp: exp,
      secondExp,
    });
  }
  return rows;
}

function getGameRows(a: GuildPage, b: GuildPage): GexpRow[] {
  const games = new Map<string, GexpRow & { total: number }>();
  for (const { id, name, exp } of a.expByGame) {
    games.set(id, {
      key: id,
      label: name,
      firstExp: exp,
      secondExp: 0,
      total: exp,
    });
  }
  for (const { id, name, exp } of b.expByGame) {
    const firstExp = games.get(id)?.firstExp ?? 0;
    games.set(id, {
      key: id,
      label: name,
      firstExp,
      secondExp: exp,
      total: firstExp + exp,
    });
  }
  return [...games.values()].sort((a, b) => b.total - a.total);
}

export function GuildCompareView({ a, b }: { a: GuildPage; b: GuildPage }) {
  const { t, i18n } = useTranslation();
  const date = getUtcDateFormat(i18n.language);
  const sides: Sides = [
    <GuildRowName key="a" guild={a} />,
    <GuildRowName key="b" guild={b} />,
  ];
  const history = getHistoryRows(a, b, date);
  const byGame = getGameRows(a, b);

  return (
    <div className="relative grow">
      <PageBackground background="guilds" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className={cn("grid grid-cols-2", BOX_GAP)}>
          <GuildNametag guild={a} />
          <GuildNametag guild={b} end />
          <Box
            as="h1"
            className={cn(HEADING_BOX, "content:text-mc-2 content:mc-crisp")}
          >
            <span className="sr-only">
              {t("compare.versus", { a: a.name, b: b.name })} ·{" "}
            </span>
            {t("compare.guildHeading")}
          </Box>
        </div>
        {getGuildPairs(a, b, date).map(({ title, pairs }) => (
          <CompareSection
            key={title ?? "summary"}
            title={title && t(title)}
            pairs={pairs}
            sides={sides}
          />
        ))}
        <div
          className={cn(
            "grid grid-cols-1 lg:grid-cols-2 lg:[&>:only-child]:col-span-2",
            BOX_GAP,
          )}
        >
          {history.length > 0 && (
            <GuildGexpTable
              title={t("guild.history")}
              heading={t("default:stats.guild.date")}
              guilds={[a, b]}
              rows={history}
            />
          )}
          {byGame.length > 0 && (
            <GuildGexpTable
              title={t("guild.byGame")}
              heading={t("default:stats.game")}
              guilds={[a, b]}
              rows={byGame}
              showGameIcons
            />
          )}
        </div>
      </div>
    </div>
  );
}

function GuildNametag({
  guild,
  end = false,
}: {
  guild: GuildPage;
  end?: boolean;
}) {
  return (
    <Box
      className={cn(
        "content:flex content:items-center",
        end && "content:justify-end content:text-end",
      )}
    >
      <Link
        to="/{-$locale}/guild/$name"
        params={{ name: guild.name }}
        className="mc-crisp min-w-0 wrap-anywhere text-mc-1.5 hover:underline"
      >
        <MinecraftText>{guild.nameFormatted}</MinecraftText>
      </Link>
    </Box>
  );
}

function GuildRowName({ guild }: { guild: GuildPage }) {
  return (
    <h3 className="mc-crisp min-w-0 wrap-anywhere text-mc-1.5">
      <MinecraftText>{guild.nameFormatted}</MinecraftText>
    </h3>
  );
}

function GuildGexpTable({
  title,
  heading,
  guilds,
  rows,
  showGameIcons = false,
}: {
  title: string;
  heading: string;
  guilds: [GuildPage, GuildPage];
  rows: GexpRow[];
  showGameIcons?: boolean;
}) {
  const n = useNumberFormat();

  return (
    <Box title={<h2 className="mc-crisp text-mc-1.5 text-mc-gray">{title}</h2>}>
      <table className="w-full table-fixed text-mc-1.5">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr className="text-mc-gray">
            <th scope="col" className="w-2/5 px-2 pb-2 text-start font-normal">
              <span className="mc-crisp">{heading}</span>
            </th>
            {guilds.map((guild, index) => (
              <th
                key={index}
                scope="col"
                className="px-2 pb-2 text-end font-normal wrap-anywhere"
              >
                <MinecraftText className="mc-crisp">
                  {guild.nameFormatted}
                </MinecraftText>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, firstExp, secondExp }) => (
            <tr
              key={key}
              className="border-t-2 border-black/20 [&>td]:mc-crisp"
            >
              <th scope="row" className="px-2 py-1 text-start font-normal">
                {showGameIcons ? (
                  <span className="flex items-center gap-2">
                    {hasGameIcon(key) && (
                      <span aria-hidden className="shrink-0">
                        <GameIcon game={key} />
                      </span>
                    )}
                    <span className="mc-crisp min-w-0 wrap-anywhere">
                      {label}
                    </span>
                  </span>
                ) : (
                  <span className="mc-crisp">{label}</span>
                )}
              </th>
              {[firstExp, secondExp].map((value, index) => (
                <td
                  key={index}
                  className={cn(
                    "px-2 py-1 text-end",
                    value > Math.min(firstExp, secondExp)
                      ? "text-mc-green"
                      : "text-mc-dark-green",
                  )}
                >
                  {n(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
}
