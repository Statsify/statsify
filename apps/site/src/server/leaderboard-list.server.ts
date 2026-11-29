/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE } from "~/i18n/locales";
import { IMMUTABLE_HEADERS, cacheHeaders } from "~/lib/cache";
import { createHash } from "node:crypto";
import { readNamespace } from "~/i18n/i18n.server";
import { removeFormatting } from "@statsify/util/util";
import { rpcServerClient } from "./rpc.server";
import type { ListGroup } from "~/features/leaderboards/leaderboard-list";

interface BuiltList {
  groups: ListGroup[];
  json: string;
  hash: string;
}

let current: BuiltList | undefined;
let building: Promise<BuiltList> | undefined;

// The list is schema metadata, which changes only with a deploy.
export function leaderboardList(): Promise<BuiltList> {
  building ??= build().then(
    (list) => {
      current = list;
      return list;
    },
    (error: unknown) => {
      building = undefined;
      throw error;
    },
  );

  return building;
}

// The loader of `/leaderboards` awaits `leaderboardList` before the server
// renders this.
export const builtLeaderboardList = (): ListGroup[] | undefined =>
  current?.groups;

// "BedWars - Wins" and "BedWars Wins" read "Wins" under their BedWars heading.
function getShortName(board: string, group: string) {
  const short = /^ ?-? (.+)$/.exec(board.slice(group.length));
  return board.startsWith(group) && short ? short[1] : board;
}

async function build(): Promise<BuiltList> {
  const [groups, defaults] = await Promise.all([
    rpcServerClient.leaderboard.list(),
    readNamespace(DEFAULT_LOCALE, "default"),
  ]);

  const word = (key: string) => {
    const text = key
      .split(".")
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        defaults,
      );
    return typeof text === "string" && !text.includes("{{") ? text : undefined;
  };

  const list = groups.map(({ key, game, formatted, leaderboards }) => {
    const name = removeFormatting(formatted);

    return {
      key,
      game,
      name,
      formatted,
      leaderboards: leaderboards.map(
        ({ field, name: fullName, label, aliases }) => {
          const board = getShortName(fullName, name);
          // The words the filter should also match where the short name lacks
          // them.
          const extra = [label && word(label), ...(aliases ?? [])].filter(
            (term): term is string =>
              Boolean(term) &&
              !board.toLowerCase().includes(term!.toLowerCase()),
          );
          return {
            field,
            name: board,
            ...(extra.length > 0 && { terms: extra.join(" ") }),
          };
        },
      ),
    };
  });

  const json = JSON.stringify(list);
  return {
    groups: list,
    json,
    hash: createHash("sha256").update(json).digest("hex").slice(0, 12),
  };
}

// A page from before the list changed asks for its old hash, so that answer is
// cached briefly.
export async function leaderboardListResponse(hash: string): Promise<Response> {
  const list = await leaderboardList();
  const cache =
    hash === list.hash ? IMMUTABLE_HEADERS : cacheHeaders("max-age=60");
  return new Response(list.json, {
    headers: { "Content-Type": "application/json; charset=utf-8", ...cache },
  });
}
