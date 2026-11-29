/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import { Button } from "~/components/ui/button";
import { Fragment, useEffect, useRef, useSyncExternalStore } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { MinecraftText } from "~/components/ui/minecraft-text";
import { Search } from "~/components/search";
import { SkinHead } from "~/components/ui/skin";
import { cn } from "~/lib/util";
import { formatPosition } from "@statsify/profiles/format-position";
import { parseFormatting } from "@statsify/util/format-codes";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";
import type { AroundMiss } from "./leaderboard-data";
import type { CSSProperties } from "react";
import type { LeaderboardPage } from "@statsify/contract";

const HEADER =
  "flex h-10 items-center border-b-2 border-black/30 bg-blackify-800 px-2 text-mc-1 text-mc-gray";
const PLAYER =
  "sticky start-0 col-span-3 grid grid-cols-subgrid border-black/30 max-md:border-e-2";
const VALUES = "col-span-(--columns) grid grid-cols-subgrid";
// Phone rows scroll under the frozen cells, so both need an opaque base.
const BASE = "max-md:bg-blackify-800";
const CELL = "flex h-12 items-center px-2";
// Gradients, not colors, so they layer over the opaque base.
const STRIPE = "bg-linear-to-r from-black/15 to-black/15";
const HIGHLIGHT = "bg-linear-to-r from-white/35 to-white/35";

// From 33rem the widest position, the head, a full name and a value column fit.
const NARROW_ONLY = "@min-[33rem]:hidden";
const WIDE_ONLY = "@max-[33rem]:hidden";
const FULL_NAME_COLUMN = "@min-[33rem]:[--name:18.25rem]";

function getNameColor(name: string): string {
  let color = "";

  for (const { code } of parseFormatting(name)) {
    if (code?.kind === "color") color = `§${code.code}`;
    else if (code?.kind === "hex") color = `§${code.hex}`;
    else if (code?.kind === "reset") color = "";
  }

  return color;
}

const PHONE = "(width < 48rem)";

const subscribePhone = (onChange: () => void) => {
  const query = matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

export function useHighlightScroll<T extends HTMLElement>(
  page: LeaderboardPage,
) {
  const ref = useRef<T>(null);
  const router = useRouter();

  useEffect(() => {
    const row = ref.current;
    if (!row) return;

    const scroll = () =>
      row.scrollIntoView({ block: "center", inline: "nearest" });
    scroll();
    // A client navigation scrolls the window to the top once the page renders.
    const unsubscribe = router.subscribe("onRendered", () => {
      unsubscribe();
      if (scrollY === 0) scroll();
    });
    return unsubscribe;
  }, [page, router]);

  return ref;
}

// From `md` up the header sticks to the page, so no ancestor may set overflow.
export function LeaderboardTable({ page }: { page: LeaderboardPage }) {
  const { t } = useTranslation();
  const n = useNumberFormat();
  // Only phones scroll the table, so the server renders their tab stop.
  const phone = useSyncExternalStore(
    subscribePhone,
    () => matchMedia(PHONE).matches,
    () => true,
  );

  const highlightRef = useHighlightScroll<HTMLDivElement>(page);

  if (page.rows.length === 0) {
    return (
      <p className="text-mc-1.5 text-mc-gray text-center">
        {t("leaderboards.empty")}
      </p>
    );
  }

  const format = (value: string | number) =>
    typeof value === "number" ? n(value) : value;

  // The phone name column cedes room to a long position for a value column.
  const positionLength = `#${n(page.rows[page.rows.length - 1].position)}`
    .length;
  const cap = Math.min(90, Math.max(40, 108 - 6 * positionLength)) / 10 + 2.5;
  const shortName = `clamp(4rem, ${cap}rem + 100cqw - 307px, ${cap}rem)`;

  return (
    <Box>
      <section
        aria-label={page.name}
        /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex --
         * a scrolling region, so keyboards can scroll it */
        tabIndex={phone ? 0 : undefined}
        className="@container max-h-svh overflow-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-white/60 md:max-h-none md:overflow-visible"
      >
        <div
          className={cn(
            "grid w-max min-w-full grid-cols-[max-content_max-content_minmax(var(--name),1fr)_repeat(var(--columns),max-content)] [--name:var(--short-name)] md:w-auto md:min-w-0 md:grid-cols-[max-content_max-content_minmax(0,1fr)_repeat(var(--columns),max-content)]",
            FULL_NAME_COLUMN,
          )}
          style={
            {
              "--columns": page.fields.length,
              "--short-name": shortName,
            } as CSSProperties
          }
        >
          {/* The corner is frozen both ways, above the header row and the
              player columns. */}
          <div className={cn(PLAYER, "top-0 z-20 bg-blackify-800")}>
            <div className={cn(HEADER, "justify-end")}>
              {t("leaderboards.position")}
            </div>
            <div className={cn(HEADER, "col-span-2")}>
              {t("leaderboards.player")}
            </div>
          </div>
          {page.fields.map((field) => (
            <div
              key={field}
              className={cn(HEADER, "sticky top-0 z-10 justify-end")}
            >
              {field}
            </div>
          ))}
          {page.rows.map((row, index) => {
            const tone = row.highlight ? HIGHLIGHT : index % 2 === 1 && STRIPE;

            return (
              <Fragment key={row.uuid}>
                <div className={cn(PLAYER, BASE, tone, "z-10")}>
                  {/* `scroll-mt-10` keeps a `#<uuid>` row clear of the frozen
                      header. */}
                  <div
                    id={row.uuid}
                    ref={row.highlight ? highlightRef : undefined}
                    className={cn(CELL, "scroll-mt-10 justify-end")}
                  >
                    <MinecraftText className="text-mc-1.5 md:text-mc-2">
                      {formatPosition(n, row.position)}
                    </MinecraftText>
                  </div>
                  <div className={cn(CELL, "justify-center", WIDE_ONLY)}>
                    <SkinHead uuid={row.uuid} size={24} />
                  </div>
                  <div
                    className={cn(
                      CELL,
                      "col-start-3 min-w-0 contain-inline-size",
                    )}
                  >
                    {/* `MinecraftText` puts its class on every segment, so a
                        wrapper truncates. */}
                    <Link
                      to="/{-$locale}/player/$name"
                      params={{ name: row.username }}
                      className="flex min-h-11 min-w-0 items-center hover:underline"
                    >
                      <span className={cn("min-w-0 truncate", WIDE_ONLY)}>
                        <MinecraftText className="text-mc-1.5 md:text-mc-2">
                          {row.name}
                        </MinecraftText>
                      </span>
                      <span className={cn("min-w-0 truncate", NARROW_ONLY)}>
                        <MinecraftText className="text-mc-1.5">{`${getNameColor(row.name)}${row.username}`}</MinecraftText>
                      </span>
                    </Link>
                  </div>
                </div>
                <div className={cn(VALUES, BASE, tone)}>
                  {row.values.map((value, column) => (
                    <div
                      key={page.fields[column]}
                      className={cn(
                        CELL,
                        "justify-end text-mc-1.5 md:text-mc-2",
                      )}
                    >
                      {format(value)}
                    </div>
                  ))}
                </div>
              </Fragment>
            );
          })}
        </div>
      </section>
    </Box>
  );
}

export function PageNav({
  field,
  page,
  pages,
}: {
  field: string;
  page: number;
  pages: number;
}) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  return (
    // Phones put the page count above the two buttons, so nothing wraps or
    // overflows.
    <nav
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
      aria-label={t("leaderboards.title")}
    >
      <PageLink
        field={field}
        page={page - 1}
        label={t("leaderboards.previous")}
        disabled={page <= 0}
      />
      <p className="order-first basis-full text-mc-1 whitespace-nowrap text-center sm:order-none sm:basis-auto sm:text-mc-1.5">
        {t("leaderboards.page", {
          page: n(page + 1),
          pages: n(Math.max(pages, 1)),
        })}
      </p>
      <PageLink
        field={field}
        page={page + 1}
        label={t("leaderboards.next")}
        disabled={page + 1 >= pages}
      />
    </nav>
  );
}

function PageLink({
  field,
  page,
  label,
  disabled,
}: {
  field: string;
  page: number;
  label: string;
  disabled: boolean;
}) {
  return (
    <Button asChild size="small" className="min-w-32 sm:min-w-40">
      <Link
        to="/{-$locale}/leaderboards/$field"
        params={{ field }}
        // URLs count pages from 1, and the first page has no `?page=`.
        search={{ page: page > 0 ? page + 1 : undefined }}
        preload={false}
        disabled={disabled}
        aria-disabled={disabled}
      >
        {label}
      </Link>
    </Button>
  );
}

export function FindPlayer({
  field,
  miss,
}: {
  field: string;
  miss?: AroundMiss;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="flex w-full max-w-200 flex-col gap-2 self-center">
      <Search
        compact
        className="w-full"
        placeholder={t("leaderboards.find")}
        onSearch={(name) =>
          navigate({
            to: "/{-$locale}/leaderboards/$field",
            params: { field },
            search: { around: name },
          })
        }
      />
      {miss && (
        <p className="text-mc-1 text-mc-yellow text-center">
          {t(`leaderboards.${miss.kind}`, { name: miss.name })}
        </p>
      )}
    </div>
  );
}
