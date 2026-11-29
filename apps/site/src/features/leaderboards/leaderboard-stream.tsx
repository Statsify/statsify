/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/util";
import {
  type Direction,
  type StreamError,
  useLeaderboardStream,
} from "./use-leaderboard-stream";
import { FindPlayer, PageNav } from "./leaderboard-table";
import { LeaderboardBoxes } from "./leaderboard-boxes";
import { Link, useHydrated } from "@tanstack/react-router";
import { useMemo } from "react";
import { useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";
import type { LeaderboardView } from "./leaderboard-data";

const TEXT_BUTTON =
  "mc-crisp inline-flex min-h-11 items-center text-mc-1.5 text-mc-yellow underline underline-offset-2";

const pageLink = (field: string, page: number) => ({
  to: "/{-$locale}/leaderboards/$field" as const,
  params: { field },
  search: { page: page > 0 ? page + 1 : undefined },
});

interface PageControlProps {
  field: string;
  direction: Direction;
  page: number;
  capped: boolean;
  error?: StreamError;
  loading?: Direction;
  onLoad: (direction: Direction) => void;
}

function PageControl({
  field,
  direction,
  page,
  capped,
  error,
  loading,
  onLoad,
}: PageControlProps) {
  const { t } = useTranslation();
  const n = useNumberFormat();

  if (capped) {
    return (
      <Button asChild size="small" className="min-w-40">
        <Link {...pageLink(field, page)}>
          {t("leaderboards.stream.continue", { page: n(page + 1) })}
        </Link>
      </Button>
    );
  }

  if (error) {
    return (
      <>
        <p className="mc-crisp text-mc-1.5 text-mc-yellow text-center">
          {t(`leaderboards.stream.${error}`, { page: n(page + 1) })}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {error !== "gone" && (
            <Button asChild size="small" className="min-w-40">
              <button type="button" onClick={() => onLoad(direction)}>
                {t("leaderboards.stream.retry")}
              </button>
            </Button>
          )}
          <Link {...pageLink(field, page)} className={TEXT_BUTTON}>
            {t("leaderboards.stream.open", { page: n(page + 1) })}
          </Link>
        </div>
      </>
    );
  }

  return (
    <Button asChild size="small" className="min-w-40">
      <Link
        {...pageLink(field, page)}
        preload={false}
        aria-disabled={loading !== undefined || undefined}
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          onLoad(direction);
        }}
      >
        {loading === direction
          ? t("leaderboards.loading")
          : t(
              direction === "next"
                ? "leaderboards.stream.more"
                : "leaderboards.stream.previous",
            )}
      </Link>
    </Button>
  );
}

export function LeaderboardStream({
  view,
  visitKey,
}: {
  view: LeaderboardView;
  visitKey: string;
}) {
  const { t } = useTranslation();
  const hydrated = useHydrated();
  const stream = useLeaderboardStream(view, visitKey);
  const { chunks, first, last, pages, errors } = stream;
  const board = chunks[0].page;
  const pageChunks = useMemo(
    () => chunks.map(({ page, shownRows }) => ({ ...page, rows: shownRows })),
    [chunks],
  );
  const load = (direction: Direction) => void stream.load(direction);

  const browsing = stream.hasNext || stream.hasPrevious || chunks.length > 1;

  return (
    <>
      <FindPlayer
        field={board.field}
        pages={pages}
        miss={stream.openingPage.miss}
      />
      {/* A wider board fitted to the search row would end just past its edges.
       */}
      <div
        ref={stream.rootRef}
        tabIndex={-1}
        className={cn(
          "relative flex flex-col gap-4 focus-ring-none",
          board.columns.length <= 2 && "w-full max-w-200 self-center",
        )}
      >
        {hydrated && stream.hasNext && (
          <button
            type="button"
            onClick={() =>
              document
                .querySelector("footer")
                ?.querySelector<HTMLElement>("a, button")
                ?.focus()
            }
            className="sr-only bg-blackify-800 text-mc-1.5 text-mc-white focus:not-sr-only focus:absolute focus:start-0 focus:top-0 focus:z-10 focus:px-4 focus:py-3"
          >
            {t("leaderboards.stream.skip")}
          </button>
        )}
        {stream.hasPrevious && (
          <div data-stream-edge className="flex flex-col items-center gap-2">
            <PageControl
              field={board.field}
              direction="previous"
              page={first - 1}
              capped={stream.capped}
              error={errors.previous}
              loading={stream.loading}
              onLoad={load}
            />
          </div>
        )}
        <LeaderboardBoxes
          page={board}
          chunks={pageChunks}
          busy={stream.loading !== undefined}
        />
        <div
          ref={stream.bottomRef}
          data-stream-edge
          className="flex flex-col gap-4"
        >
          {(stream.hasNext || (hydrated && browsing)) && (
            <div className="flex flex-col items-center gap-2">
              {stream.hasNext && (
                <PageControl
                  field={board.field}
                  direction="next"
                  page={last + 1}
                  capped={stream.capped}
                  error={errors.next}
                  loading={stream.loading}
                  onLoad={load}
                />
              )}
              {hydrated && browsing && (
                <p className="mc-crisp text-mc-1 text-mc-gray text-center">
                  {t("leaderboards.stream.notice")}
                </p>
              )}
            </div>
          )}
          <PageNav field={board.field} page={first} last={last} pages={pages} />
        </div>
        <output aria-atomic className="sr-only">
          {stream.status}
        </output>
      </div>
    </>
  );
}
