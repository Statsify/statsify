/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/prefer-tag-over-role --
 * the APG combobox: the input needs
   role="combobox", and the suggestions are a styled listbox of links, which
   <datalist> can't be. */

import { Link, linkOptions, useNavigate } from "@tanstack/react-router";
import { SearchIcon } from "~/components/icons/search";
import { SkinHead } from "~/components/ui/skin";
import { cn } from "~/lib/util";
import { orpc } from "~/lib/orpc";
import { useDebounce } from "~/hooks/use-debounce";
import { useRecentPlayers } from "~/features/player/recent";
import { useOutsideClick } from "~/hooks/use-outside-click";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_CACHE_TIME_MS = 5 * 60 * 1000;

export type SearchTarget = "player" | "bingo" | "results" | GameTarget;

interface GameTarget {
  game: string;
  search: { mode?: string; submode?: string; period?: string };
}

// The keyboard scrolling reads `itemHeight`, so it must match `item`.
// `rows` must match how many rows the sheet can show at once, counting one cut
// off at each edge.
const SIZES = {
  regular: {
    itemHeight: 56,
    rows: 7,
    item: "h-14 px-4 gap-4",
    bar: "h-16 px-4 gap-4",
    icon: "size-8",
    head: 32,
    headSlot: "size-8",
    text: "text-mc-2",
    sheet: "max-h-61 sm:max-h-75",
  },
  compact: {
    itemHeight: 44,
    rows: 8,
    item: "h-11 px-3 gap-3",
    bar: "h-11 px-3 gap-3",
    icon: "size-6",
    head: 24,
    headSlot: "size-6",
    text: "text-mc-1.5",
    sheet: "max-h-64 sm:max-h-75",
  },
} as const;

/**
 * The history state of a page the search opens: its player updates as for a bot
 * command (`RefreshBar`). Not in the
 * URL, so a shared link doesn't.
 */
export const searchState = () => ({ searchedAt: Date.now() });

function getSearchLink(name: string, target: SearchTarget) {
  if (typeof target === "object") {
    return linkOptions({
      to: "/{-$locale}/player/$name/$game",
      params: { name, game: target.game },
      search: target.search,
      state: searchState,
    });
  }

  switch (target) {
    case "bingo":
      return linkOptions({
        to: "/{-$locale}/player/$name/bingo",
        params: { name },
        state: searchState,
      });
    case "results":
      return linkOptions({
        to: "/{-$locale}/player",
        search: { q: name },
        state: searchState,
      });
    case "player":
      return linkOptions({
        to: "/{-$locale}/player/$name",
        params: { name },
        state: searchState,
      });
  }
}

const isTyping = (event: KeyboardEvent) =>
  event.isComposing ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey ||
  (event.target instanceof HTMLElement &&
    (event.target.isContentEditable ||
      event.target.matches("input, textarea, select")));

type SearchProps = {
  className?: string;
  defaultValue?: string;
  disabled?: boolean;
  compact?: boolean;
  shortcut?: boolean;
  // Until something is typed, the sheet lists the players this device viewed
  // last.
  recent?: boolean;
  placeholder?: string;
} & (
  | { target?: SearchTarget; onSearch?: never }
  | { target?: never; onSearch: (name: string) => unknown }
);

export function Search({
  className,
  defaultValue = "",
  disabled,
  target = "player",
  compact = false,
  shortcut = false,
  recent = false,
  placeholder,
  onSearch,
}: SearchProps) {
  const { t } = useTranslation();
  const size = SIZES[compact ? "compact" : "regular"];
  // A box with its own placeholder (a leaderboard's "find a player") is named
  // by it, apart from the site's search.
  const label = placeholder ?? t("search.label");
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState(defaultValue);
  const [query, setQuery] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);
  const queryLength = debouncedQuery.trim().length;
  // The API answers suggestions from RediSearch alone, behind the edge-cached
  // proxy.
  const suggestions = useQuery(
    orpc.search.suggest.queryOptions({
      input: { query: debouncedQuery },
      enabled: focused && queryLength > 0 && queryLength <= 16,
      retry: false,
      gcTime: SEARCH_CACHE_TIME_MS,
      placeholderData: queryLength > 0 ? keepPreviousData : undefined,
    }),
  );
  const recentPlayers = useRecentPlayers();
  const recentNames = recent
    ? recentPlayers?.map((player) => player.name)
    : undefined;
  // The arrows put a row's name in the box without leaving the recent players.
  const names = query.trim() === "" ? recentNames : suggestions.data;
  const [selected, setSelected] = useState<number | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const go =
    onSearch ?? ((name: string) => navigate(getSearchLink(name, target)));
  const listId = useId();
  const optionId = (index: number) => `${listId}-${index}`;
  const count = names?.length ?? 0;
  const open = focused && count > 0;
  // Heads load for the rows in view, not all 25: each one is a request, and the
  // edge allows a visitor 60 in 10 seconds.
  const [firstRow, setFirstRow] = useState(0);

  // A hidden sheet loses its scroll position without a scroll event.
  if (!open && firstRow !== 0) setFirstRow(0);

  const close = () => {
    setFocused(false);
    setSelected(undefined);
  };
  // The result cards' box keeps a submitted name, since the cards below are for
  // it.
  const done = (keep = false) => {
    close();
    if (!keep) {
      setInput("");
      setQuery("");
    }
    inputRef.current?.blur();
  };

  const ref = useOutsideClick<HTMLFormElement>(close);

  useEffect(() => {
    if (!shortcut) return;

    const focus = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.defaultPrevented || isTyping(event))
        return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };

    document.addEventListener("keydown", focus);
    return () => document.removeEventListener("keydown", focus);
  }, [shortcut]);

  function onSelectionChange(selected: number) {
    setSelected(selected);
    if (names) setInput(names[selected]);

    const visible = containerRef.current?.clientHeight ?? 0;
    const maxScroll = count * size.itemHeight - visible;
    const halfVisible = Math.floor(visible / 2);
    let scrollTop =
      selected * size.itemHeight - halfVisible + size.itemHeight / 2;
    scrollTop = Math.max(0, Math.min(scrollTop, maxScroll));

    containerRef.current?.scrollTo({
      top: scrollTop,
      behavior: "instant",
    });
  }

  return (
    /* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
       -- onBlur only closes the sheet when focus leaves the whole search */
    <form
      ref={ref}
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const query = String(formData.get("search") ?? "").trim();
        if (!query) return;
        done(target === "results" && !onSearch);
        void go(query);
      }}
      // Focus going nowhere (a click on the page) is the outside click's to
      // judge.
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          close();
      }}
    >
      <div
        className={cn(
          "flex items-center bg-blackify-800 focus-within:focus-ring-inset",
          size.bar,
        )}
      >
        <SearchIcon className={cn("shrink-0 text-mc-gray", size.icon)} />
        <input
          ref={inputRef}
          name="search"
          aria-keyshortcuts={shortcut ? "/" : undefined}
          placeholder={placeholder ?? t("search.placeholder")}
          className={cn(
            "placeholder:text-mc-gray text-white focus-ring-none h-full w-full min-w-0 text-ellipsis selection:bg-white/50",
            size.text,
          )}
          value={input}
          onChange={(event) => {
            setQuery(event.target.value);
            setInput(event.target.value);
            setFocused(true);
          }}
          // Enter submits the form natively; the arrows move through the
          // suggestions when there are any.
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              close();
              return;
            }

            if (count === 0) return;

            if (event.key === "ArrowDown") {
              event.preventDefault();
              onSelectionChange(((selected ?? -1) + 1) % count);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              onSelectionChange(selected ? selected - 1 : count - 1);
            }
          }}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={
            selected === undefined ? undefined : optionId(selected)
          }
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="search"
          disabled={disabled}
          onFocus={() => setFocused(true)}
          aria-label={label}
        />
      </div>
      <div
        ref={containerRef}
        id={listId}
        role="listbox"
        aria-label={label}
        hidden={!open}
        onScroll={(event) =>
          setFirstRow(
            Math.floor(event.currentTarget.scrollTop / size.itemHeight),
          )
        }
        className={cn(
          "absolute z-100 w-full overflow-auto bg-blackify-800 shadow-[4px_4px_0_rgb(0_0_0_/_0.5)]",
          size.sheet,
        )}
      >
        {names?.map((name, index) => (
          <SearchPlayer
            key={name}
            id={optionId(index)}
            player={name}
            head={index >= firstRow && index < firstRow + size.rows}
            selected={selected === index}
            target={target}
            compact={compact}
            onSearch={onSearch}
            onPick={() => done()}
          />
        ))}
      </div>
    </form>
  );
}

function SearchPlayer({
  id,
  player,
  head,
  selected = false,
  target,
  compact,
  onSearch,
  onPick,
}: {
  id: string;
  player: string;
  // A row out of view keeps its head's slot but loads no head.
  head: boolean;
  selected?: boolean;
  target: SearchTarget;
  compact: boolean;
  onSearch?: (name: string) => unknown;
  onPick: () => void;
}) {
  const size = SIZES[compact ? "compact" : "regular"];
  const className = cn(
    "relative flex items-center w-full hover:bg-white/10 active:bg-white/5 aria-selected:bg-white/10 aria-selected:before:content-[''] aria-selected:before:absolute aria-selected:before:bg-blueify-500 aria-selected:before:h-full aria-selected:before:w-1 aria-selected:before:left-0",
    size.item,
  );
  const content = (
    <>
      <span className={cn("shrink-0", size.headSlot)}>
        {head && <SkinHead name={player} size={size.head} />}
      </span>
      <p className={cn("text-white selection:bg-white/50", size.text)}>
        {player}
      </p>
    </>
  );

  // Rows are reached with the arrow keys (`aria-activedescendant`), so Tab
  // leaves the box rather than walking them.
  if (onSearch) {
    return (
      <button
        id={id}
        type="button"
        role="option"
        tabIndex={-1}
        onClick={() => {
          onPick();
          void onSearch(player);
        }}
        aria-selected={selected}
        className={className}
      >
        {content}
      </button>
    );
  }

  // A suggestion opens the page it names, never the result cards.
  return (
    <Link
      {...getSearchLink(player, target === "results" ? "player" : target)}
      id={id}
      role="option"
      tabIndex={-1}
      onClick={onPick}
      aria-selected={selected}
      className={className}
    >
      {content}
    </Link>
  );
}
