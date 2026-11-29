/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { BOX_GAP, Box, HEADING_BOX } from "~/components/ui/box";
import { Button } from "~/components/ui/button";
import { Chevron } from "~/components/icons/chevron";
import { CompareForm } from "~/features/compare/compare-form";
import { Error, ErrorText } from "~/components/ui/error";
import { GUILD_GEXP_SECTIONS } from "./guild-data";
import { GameIcon, hasGameIcon } from "~/components/ui/game-icon";
import { GUILD_NAME_MAX_LENGTH } from "@statsify/contract/refresh";
import { Hint } from "~/components/ui/hint";
import { HypixelLookup } from "~/components/hypixel-lookup";
import { Link, useNavigate } from "@tanstack/react-router";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { PageBackground } from "~/components/ui/background";
import { PanelToggle } from "~/features/player/share-panel";
import { SkinHead } from "~/components/ui/skin";
import { TableData } from "~/components/ui/table";
import { UpdatedAt, useNow } from "~/features/player/refresh-bar";
import { cn } from "~/lib/util";
import { getUtcDateFormat } from "~/i18n/format";
import { lookupGuild } from "~/features/player/player-actions";
import { Progression, guildXpBar } from "~/components/ui/progression";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GuildMemberRow, GuildPage } from "@statsify/contract";

export function GuildView({ guild }: { guild: GuildPage }) {
  const { t, i18n } = useTranslation();
  const n = useNumberFormat();
  const date = getUtcDateFormat(i18n.language);
  const color = guild.tagColor;
  const level = Math.floor(guild.level);
  const compareId = useId();
  const [comparing, setComparing] = useState(false);

  return (
    <div className="relative grow">
      <PageBackground background="guilds" />
      <div className="w-container flex flex-col gap-4 px-4 py-6 text-mc-white md:px-8">
        <div className={cn("grid grid-cols-1 lg:grid-cols-2", BOX_GAP)}>
          <Box className={cn(HEADING_BOX, "content:flex-col content:gap-1")}>
            <h1 className="mc-crisp min-w-0 wrap-anywhere text-center text-mc-3 md:text-mc-4">
              <MinecraftText>{guild.nameFormatted}</MinecraftText>
            </h1>
            <PanelToggle
              open={comparing}
              controls={compareId}
              onToggle={() => setComparing(!comparing)}
            >
              {t("compare.open")}
            </PanelToggle>
            <Updated updatedAt={guild.updatedAt} />
          </Box>
          {comparing && <GuildComparePanel id={compareId} name={guild.name} />}
          <Box
            title={
              <h2 className="mc-crisp text-mc-1.5 text-mc-gray">
                {t("guild.info")}
              </h2>
            }
            className="content:leading-[24px]"
          >
            {guild.master && (
              <p className="text-mc-aqua">
                {t("default:stats.guild.guildMaster")}:{" "}
                <MinecraftText>{guild.master}</MinecraftText>
              </p>
            )}
            <p className="text-mc-dark-aqua">
              {t("default:stats.guild.createdOn")}:{" "}
              <span className="text-mc-gray">
                {date.format(guild.createdAt)}
              </span>
            </p>
            <p className="text-mc-blue">
              {t("default:stats.guild.members")}:{" "}
              <span className="text-mc-white">
                {t("guild.memberCount", { count: guild.memberCount })}
              </span>
            </p>
            <p className="text-mc-dark-green">
              {t("default:stats.guild.gexp")}:{" "}
              <span className="text-mc-white">{n(guild.exp)}</span>
            </p>
          </Box>
          <Progression
            className="content:flex content:flex-col content:justify-center content:leading-[24px]"
            label={t("default:stats.guild.level")}
            progressLabel={t("default:stats.progression.gexp")}
            currentLevel={`${color}${n(guild.level)}`}
            naturalLevel={`${color}${n(level)}`}
            nextLevel={`${color}${n(level + 1)}`}
            progression={guild.progression}
            xpBar={(percent) => guildXpBar(color, percent)}
            decorativeBar
            plain
          />
          {guild.description && (
            <Box
              title={
                <h2 className="mc-crisp text-mc-1.5 text-mc-gray">
                  {t("guild.description")}
                </h2>
              }
              className="lg:col-span-2 content:break-words"
            >
              {guild.description}
            </Box>
          )}
          {guild.preferredGames.some(({ id }) => hasGameIcon(id)) && (
            <Box
              title={
                <h2 className="mc-crisp text-mc-1.5 text-mc-gray">
                  {t("guild.preferredGames")}
                </h2>
              }
              className="lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {guild.preferredGames.map(
                  ({ id, name }) =>
                    hasGameIcon(id) && (
                      <Hint key={id} full={name}>
                        <GameIcon game={id} />
                      </Hint>
                    ),
                )}
              </div>
            </Box>
          )}
        </div>
        {GUILD_GEXP_SECTIONS.map(({ id, title, periods }) => (
          <section
            key={id}
            aria-labelledby={id}
            className={cn("grid grid-cols-3", BOX_GAP)}
          >
            <Box className={cn(HEADING_BOX, "content:text-mc-gray")}>
              <h2 id={id} className="mc-crisp text-mc-1.5">
                {t(title)}
              </h2>
            </Box>
            {periods.map(({ key, label }) => (
              <TableData
                key={key}
                title={t(label, { ns: "default" })}
                value={n(guild[key])}
                color="text-mc-dark-green"
              />
            ))}
          </section>
        ))}
        <div
          className={cn(
            "grid grid-cols-1 lg:grid-cols-2 lg:[&>:only-child]:col-span-2",
            BOX_GAP,
          )}
        >
          {guild.history.length > 0 && (
            <BarList
              title={t("guild.history")}
              rows={guild.history.map(({ day, exp }) => ({
                key: day,
                label: date.format(Date.parse(day)),
                value: exp,
              }))}
            />
          )}
          {guild.expByGame.length > 0 && (
            <BarList
              title={t("guild.byGame")}
              rows={guild.expByGame.map(({ id, name, exp }) => ({
                key: id,
                label: name,
                value: exp,
                icon: id,
              }))}
            />
          )}
        </div>
        <MemberTable members={guild.members} total={guild.memberCount} />
      </div>
    </div>
  );
}

function GuildComparePanel({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box
      id={id}
      title={
        <h2 className="mc-crisp text-mc-1.5">{t("compare.guildTitle")}</h2>
      }
      className="lg:col-span-2"
    >
      <div className="mx-auto max-w-160">
        <CompareForm
          panelId={id}
          label={t("compare.guild")}
          onCompare={(b) =>
            navigate({
              to: "/{-$locale}/guild/$name/compare/$b",
              params: { name, b },
            })
          }
        />
      </div>
    </Box>
  );
}

export function GuildNotFoundView({
  name,
  onFound,
}: {
  name: string;
  onFound: (guild: { name: string }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const trimmed = name.trim();
  const valid = trimmed !== "" && trimmed.length <= GUILD_NAME_MAX_LENGTH;

  return (
    <Error>
      <div className="flex w-full max-w-160 flex-col items-center gap-4 self-center">
        <ErrorText
          heading={
            <h1 className="mc-crisp text-mc-3 lg:text-mc-4 text-mc-red font-bold">
              {t("guild.notFound.title")}
            </h1>
          }
        >
          <p className="mc-crisp text-mc-1.5 sm:text-mc-2 text-mc-gray text-center">
            {t(
              valid ? "guild.notFound.description" : "guild.notFound.invalid",
              { name },
            )}
          </p>
        </ErrorText>
        {valid ? (
          <HypixelLookup
            name={name}
            lookup={lookupGuild}
            onFound={onFound}
            unknown={t("guild.notFound.unknown", { name })}
          />
        ) : (
          <Button asChild variant="primary" className="mt-2 min-w-48">
            <Link to="/{-$locale}/guild">{t("guild.search.heading")}</Link>
          </Button>
        )}
      </div>
    </Error>
  );
}

function Updated({ updatedAt }: { updatedAt: number }) {
  const now = useNow();
  return (
    <p className="mc-crisp min-h-lh text-mc-1 text-mc-gray">
      {now !== undefined && <UpdatedAt updatedAt={updatedAt} now={now} />}
    </p>
  );
}

type BarRow = { key: string; label: string; value: number; icon?: string };

function BarList({ title, rows }: { title: string; rows: BarRow[] }) {
  const n = useNumberFormat();
  const max = Math.max(...rows.map(({ value }) => value));

  return (
    <Box title={<h2 className="mc-crisp text-mc-1.5 text-mc-gray">{title}</h2>}>
      <ul className="flex flex-col gap-1.5 text-mc-1.5">
        {rows.map(({ key, label, value, icon }) => (
          <li
            key={key}
            className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3"
          >
            <span className="flex min-w-0 items-center gap-2">
              {icon && hasGameIcon(icon) && (
                <span className="shrink-0">
                  <GameIcon game={icon} />
                </span>
              )}
              <span className="mc-crisp min-w-0 wrap-anywhere">{label}</span>
            </span>
            <span className="h-2 bg-black/30" aria-hidden>
              <span
                className="block h-full bg-mc-dark-green"
                style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }}
              />
            </span>
            <span className="mc-crisp text-end text-mc-dark-green">
              {n(value)}
            </span>
          </li>
        ))}
      </ul>
    </Box>
  );
}

const SORTS = {
  rank: (a: GuildMemberRow, b: GuildMemberRow) =>
    b.rankPriority - a.rankPriority || a.joinTime - b.joinTime,
  name: (a: GuildMemberRow, b: GuildMemberRow) =>
    a.username.localeCompare(b.username),
  joinTime: (a: GuildMemberRow, b: GuildMemberRow) => a.joinTime - b.joinTime,
} as const;

const NUMERIC_COLUMNS = [
  {
    key: "questParticipation",
    label: "default:stats.guild.quests",
    color: "text-mc-aqua",
  },
  {
    key: "daily",
    label: "default:stats.guild.daily",
    color: "text-mc-dark-green",
  },
  {
    key: "weekly",
    label: "default:stats.guild.weekly",
    color: "text-mc-dark-green",
  },
  {
    key: "monthly",
    label: "default:stats.guild.monthly",
    color: "text-mc-dark-green",
  },
] as const;

type SortKey = keyof typeof SORTS | (typeof NUMERIC_COLUMNS)[number]["key"];

function MemberTable({
  members,
  total,
}: {
  members: GuildMemberRow[];
  total: number;
}) {
  const { t, i18n } = useTranslation();
  const n = useNumberFormat();
  const date = getUtcDateFormat(i18n.language);
  const unlisted = total - members.length;
  const [sort, setSort] = useState<{ key: SortKey; reversed: boolean }>({
    key: "rank",
    reversed: false,
  });
  const key = sort.key;
  const compare =
    key === "rank" || key === "name" || key === "joinTime"
      ? SORTS[key]
      : (a: GuildMemberRow, b: GuildMemberRow) => b[key] - a[key];
  const sorted = members.toSorted(compare);
  if (sort.reversed) sorted.reverse();

  const columns: {
    key: SortKey;
    label: string;
    numeric?: boolean;
    highestFirst?: boolean;
  }[] = [
    { key: "name", label: t("guild.member") },
    { key: "rank", label: t("default:stats.guild.rank"), highestFirst: true },
    { key: "joinTime", label: t("default:stats.guild.joinedAt") },
    ...NUMERIC_COLUMNS.map(({ key, label }) => ({
      key,
      label: t(label),
      numeric: true,
      highestFirst: true,
    })),
  ];

  return (
    <Box
      title={
        <h2 className="mc-crisp text-mc-1.5 text-mc-gray">
          {t("guild.members")} ({t("guild.memberCount", { count: total })})
        </h2>
      }
    >
      {members.length > 0 && (
        <p className="mc-crisp mb-2 text-mc-1 text-mc-gray lg:hidden">
          {t("guild.scrollHint")}
        </p>
      )}
      {members.length > 0 && (
        <section
          aria-label={t("guild.members")}
          /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex --
           * Focus lets keyboard users scroll to columns off-screen. */
          tabIndex={0}
          className="-mx-2 overflow-x-auto focus-visible:focus-ring-inset"
        >
          <table className="w-full text-mc-1.5">
            <caption className="sr-only">{t("guild.members")}</caption>
            <thead>
              <tr className="text-mc-gray">
                {columns.map(
                  ({ key, label, numeric, highestFirst = false }) => {
                    const active = sort.key === key;
                    const ascending = highestFirst === sort.reversed;
                    const direction = ascending ? "ascending" : "descending";

                    return (
                      <th
                        key={key}
                        scope="col"
                        aria-sort={active ? direction : undefined}
                        className={cn(
                          "px-2 pb-2 font-normal whitespace-nowrap",
                          numeric ? "text-end" : "text-start",
                        )}
                      >
                        <button
                          type="button"
                          className={cn(
                            "inline-flex min-h-11 cursor-pointer items-center hover:text-mc-white focus-visible:focus-ring-inset",
                            active && "text-mc-yellow",
                          )}
                          onClick={() =>
                            setSort({ key, reversed: active && !sort.reversed })
                          }
                        >
                          <span className="mc-crisp">{label}</span>
                          {active && (
                            <Chevron
                              className={cn(
                                "size-6",
                                ascending ? "-rotate-90" : "rotate-90",
                              )}
                            />
                          )}
                        </button>
                      </th>
                    );
                  },
                )}
              </tr>
            </thead>
            <tbody>
              {sorted.map((member) => (
                <tr
                  key={member.uuid}
                  className="border-t-2 border-black/20 [&>td]:mc-crisp"
                >
                  <th scope="row" className="px-2 py-1 text-start font-normal">
                    <Link
                      to="/{-$locale}/player/$name"
                      params={{ name: member.uuid }}
                      className="flex items-center gap-2 whitespace-nowrap hover:underline"
                    >
                      <SkinHead
                        uuid={member.uuid}
                        size={20}
                        className="shrink-0"
                      />
                      <MinecraftText className="mc-crisp">
                        {member.displayName}
                      </MinecraftText>
                    </Link>
                  </th>
                  <td className="px-2 py-1 whitespace-nowrap text-mc-yellow">
                    {member.rank}
                  </td>
                  <td className="px-2 py-1 whitespace-nowrap text-mc-dark-aqua">
                    {date.format(member.joinTime)}
                  </td>
                  {NUMERIC_COLUMNS.map(({ key, color }) => (
                    <td key={key} className={cn("px-2 py-1 text-end", color)}>
                      {n(member[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {unlisted > 0 && (
        <p
          className={cn(
            "mc-crisp text-mc-1.5 text-mc-gray",
            members.length > 0 && "mt-2",
          )}
        >
          {t(
            unlisted === 1 ? "guild.unlistedMember" : "guild.unlistedMembers",
            { count: unlisted },
          )}
        </p>
      )}
    </Box>
  );
}
