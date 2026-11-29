/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type GroupSummary,
  type ListGroup,
  filterGroups,
  getAliasedGameKey,
  leaderboardListQuery,
} from "./leaderboard-list";
import { REDIRECT_HEADERS } from "~/lib/player-route";
import { cacheNotFoundResponse } from "~/lib/response";
import { createServerFn } from "@tanstack/react-start";
import { leaderboardList } from "~/server/leaderboard-list.server";
import { notFound, redirect } from "@tanstack/react-router";
import { ensurePlayer } from "~/features/player/resolve";
import { orNull, rpc } from "~/lib/orpc";
import { z } from "zod";
import type { LeaderboardGame, LeaderboardPage } from "@statsify/contract";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { HistoryState } from "@tanstack/react-router";

export const PAGE_SIZE = 25;

export const MAX_QUERY_LENGTH = 64;

export interface IndexData {
  groups: GroupSummary[];
  hash: string;
  matches?: GroupSummary[];
}

const summaries = (groups: ListGroup[]): GroupSummary[] =>
  groups.map(({ key, game, name, formatted, leaderboards }) => ({
    key,
    game,
    name,
    formatted,
    count: leaderboards.length,
  }));

export const getLeaderboardIndex = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(MAX_QUERY_LENGTH).optional() }))
  .handler(async ({ data }): Promise<IndexData> => {
    const list = await leaderboardList();
    const matches = data.q?.trim()
      ? { matches: summaries(filterGroups(list.groups, data.q)) }
      : {};
    return { groups: summaries(list.groups), hash: list.hash, ...matches };
  });

// The server's render has its own copy, so it leaves the list out of the page's
// data.
export const listForClient = (
  queryClient: QueryClient,
  hash: string,
): Promise<ListGroup[] | undefined> =>
  import.meta.env.SSR
    ? Promise.resolve(undefined)
    : queryClient.fetchQuery(leaderboardListQuery(hash)).catch(() => undefined);

// Every leaderboard's field has a dot, so a key without one is a game's index.
export const isGameKey = (field: string): boolean => !field.includes(".");

// An unknown game is a 404, cached like an unknown leaderboard.
export async function loadLeaderboardGame(
  key: string,
): Promise<LeaderboardGame> {
  const game =
    key.length <= 32 ? await orNull(rpc.leaderboard.game({ key })) : null;
  if (game) return game;

  // Another case, or a short name the player URLs take too (`bw`, `tnt`), lands
  // on the game's own key.
  const lower = key.toLowerCase();
  const aliases = [
    ...new Set([lower, getAliasedGameKey(lower) ?? lower]),
  ].filter((alias) => alias !== key && alias.length <= 32);
  const found = await Promise.all(
    aliases.map((alias) => orNull(rpc.leaderboard.game({ key: alias }))),
  );
  const alias = aliases.find((_, index) => found[index]);
  if (alias)
    throw redirect({
      to: "/{-$locale}/leaderboards/$field",
      params: { field: alias },
      search: true,
      statusCode: 301,
      headers: REDIRECT_HEADERS,
    });

  cacheNotFoundResponse();
  throw notFound();
}

interface PageQuery {
  field: string;
  page?: number;
  around?: string;
}

export interface AroundMiss {
  kind: "unknown" | "unranked" | "moved";
  name: string;
}

export interface LeaderboardView {
  page: LeaderboardPage;
  miss?: AroundMiss;
  noindex: boolean;
}

export interface StreamState {
  key: string;
  field: string;
}

export interface StreamChunk {
  page: LeaderboardPage;
  // None ends the board, while a page of players already shown doesn't.
  rawRowCount: number;
  miss?: AroundMiss;
  openingPage?: boolean;
}

export const streamKey = (field: string, key: string) =>
  ["leaderboard-stream", field, key] as const;

export type EntryState = HistoryState & { __TSR_key?: string };

// An entry the stream hasn't replaced yet is still on its opening page.
export const getVisitStream = (state: EntryState, field: string): StreamState =>
  state.leaderboardStream?.field === field
    ? state.leaderboardStream
    : // eslint-disable-next-line no-underscore-dangle -- the history entry's key, under TanStack's name
      { key: state.__TSR_key ?? "", field };

// One input shape and order, so the edge caches one copy of each page.
export const fetchStreamPage = (
  field: string,
  page: number,
  signal?: AbortSignal,
) => rpc.leaderboard.page({ field, page, size: PAGE_SIZE }, { signal });

// A page the visit's stream already holds costs no request.
export function streamView(
  queryClient: QueryClient,
  field: string,
  state: EntryState,
  {
    page,
    around,
    position,
  }: { page: number; around?: string; position?: number },
): LeaderboardView | undefined {
  // The stream only writes `?page=`, so a URL with `around` or `position` is
  // still on the page the stream opened.
  const selector = around !== undefined || position !== undefined;
  const chunks = queryClient.getQueryData<InfiniteData<StreamChunk, number>>(
    streamKey(field, getVisitStream(state, field).key),
  )?.pages;
  const chunk = chunks?.find((chunk) =>
    selector ? chunk.openingPage : chunk.page.page === page,
  );
  return (
    chunk && {
      page: chunk.page,
      miss: chunk.miss,
      noindex: chunk.page.page > 0 || selector,
    }
  );
}

export async function loadLeaderboardPage(
  queryClient: QueryClient,
  field: string,
  {
    page,
    around,
    position,
  }: { page: number; around?: string; position?: number },
): Promise<LeaderboardView> {
  if (!around && position) {
    const held = await requireShownPage(
      field,
      Math.floor((position - 1) / PAGE_SIZE),
    );
    return {
      page: {
        ...held,
        rows: held.rows.map((row) => ({
          ...row,
          highlight: row.position === position,
        })),
      },
      noindex: true,
    };
  }

  if (!around)
    return { page: await requireShownPage(field, page), noindex: page > 0 };

  const identity = await ensurePlayer(queryClient, around);
  if (!identity)
    return {
      page: await requireShownPage(field, page),
      miss: { kind: "unknown", name: around },
      noindex: true,
    };

  const anchored = await fetchPage({ field, around: identity.uuid });
  if (anchored) {
    // The API marks the rank it looked up, which may be someone else's by now.
    const rows = anchored.rows.map((row) => ({
      ...row,
      highlight: row.uuid === identity.uuid,
    }));
    const moved = !rows.some((row) => row.highlight);
    return {
      page: { ...anchored, rows },
      ...(moved && { miss: { kind: "moved", name: identity.username } }),
      noindex: true,
    };
  }

  return {
    page: await requireShownPage(field, page),
    miss: { kind: "unranked", name: identity.username },
    noindex: true,
  };
}

/**
 * The page, but past the last page goes to the last page, cached for a minute
 * only, since the board can grow. The
 * redirect drops `around` and `position`, which led past the end too.
 */
async function requireShownPage(
  field: string,
  page: number,
): Promise<LeaderboardPage> {
  const shown = await requirePage({ field, page });
  if (shown.rows.length === 0 && shown.pages > 0 && page >= shown.pages) {
    throw redirect({
      to: ".",
      search: (prev) => ({
        ...prev,
        page: shown.pages > 1 ? shown.pages : undefined,
        around: undefined,
        position: undefined,
      }),
      statusCode: 301,
      headers: {
        "Cache-Control": "public, max-age=60",
        "CDN-Cache-Control": "max-age=60",
      },
    });
  }
  return shown;
}

async function requirePage(input: PageQuery): Promise<LeaderboardPage> {
  const page = await fetchPage(input);
  if (!page) {
    // Unknown leaderboards are cached like unknown players.
    cacheNotFoundResponse();
    throw notFound();
  }
  return page;
}

// The API answers BAD_REQUEST for a page number past 2^53.
async function fetchPage(input: PageQuery): Promise<LeaderboardPage | null> {
  return orNull(rpc.leaderboard.page({ ...input, size: PAGE_SIZE }), [
    "NOT_FOUND",
    "BAD_REQUEST",
  ]);
}
