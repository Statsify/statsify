/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { DEFAULT_LOCALE, type Locale, isSupportedLocale } from "~/i18n/locales";
import { type GlossaryWords, readGlossary } from "~/i18n/i18n.server";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn, createServerFn } from "@tanstack/react-start";
import { rpc } from "~/lib/orpc";
import { z } from "zod";
import type { GlossaryEntry } from "@statsify/contract";

const NAMED_GAMES = 3;

export type BoardLink = { field: string } | { search: true } | null;

export interface GlossaryItem extends Pick<
  GlossaryEntry,
  "key" | "label" | "params" | "color" | "formula"
> {
  name?: string;
  text: string;
  games: string[];
  more: number;
  boards: number;
  link: BoardLink;
}

export interface GlossaryGroup {
  key: string;
  // The page names the ratios and the shared stats itself.
  game: string | null;
  items: GlossaryItem[];
}

export const glossaryWordsQuery = (hash: string) =>
  queryOptions({
    queryKey: ["glossary-words", hash],
    queryFn: async (): Promise<GlossaryWords> => {
      const response = await fetch(`/glossary-${hash}.json`);
      if (!response.ok)
        throw new Error(`/glossary-${hash}.json answered ${response.status}`);
      return (await response.json()) as GlossaryWords;
    },
    staleTime: Infinity,
  });

interface WordsInput {
  queryClient: QueryClient;
  locale: Locale;
  hash: string;
}

export const loadGlossaryWords = createIsomorphicFn()
  .server(({ locale }: WordsInput) => readGlossary(locale))
  .client(({ queryClient, hash }: WordsInput) =>
    queryClient.ensureQueryData(glossaryWordsQuery(hash)),
  );

function getBoardLink(
  board: string | null,
  ranked: GlossaryEntry["games"],
  boards: number,
): BoardLink {
  if (board) return { field: board };
  if (ranked.length === 1) return { field: ranked[0].key };
  if (boards > 0) return { search: true };
  return null;
}

export const getGlossary = createServerFn({ method: "GET" })
  .validator(z.object({ locale: z.string().max(16) }))
  .handler(async ({ data }): Promise<GlossaryGroup[]> => {
    const locale = isSupportedLocale(data.locale)
      ? data.locale
      : DEFAULT_LOCALE;
    const [{ games, groups }, words] = await Promise.all([
      rpc.content.glossary(),
      readGlossary(locale),
    ]);

    return groups.map(({ key, entries }) => ({
      key,
      game: key === "ratios" || key === "shared" ? null : games[key],
      items: entries.map(({ games: shown, board, ...entry }) => {
        const ranked = shown.filter(({ boards }) => boards > 0);
        const boards = ranked.reduce((sum, { boards }) => sum + boards, 0);

        return {
          ...entry,
          ...(words[entry.key]?.name && { name: words[entry.key].name }),
          text: words[entry.key]?.text ?? "",
          games: shown.slice(0, NAMED_GAMES).map(({ key }) => games[key]),
          more: Math.max(0, shown.length - NAMED_GAMES),
          boards,
          link: getBoardLink(board, ranked, boards),
        };
      }),
    }));
  });

export const getPrestiges = () => rpc.content.prestiges();
