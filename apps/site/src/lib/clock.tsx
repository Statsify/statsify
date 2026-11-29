/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createRelativeTime, formatCountdown, shortDate } from "~/i18n/format";
import { useHydrated } from "@tanstack/react-router";

// Stands in for a template's `{{time}}`, so the clock script can fill it.
export const TIME_SLOT = "\u0000";

// The script runs this function's source, so it may only use its arguments.
function createClock(
  relativeTime: ReturnType<typeof createRelativeTime>,
  countdown: typeof formatCountdown,
  date: typeof shortDate,
  slot: string,
) {
  const fill = (template: string, time: string) => template.replace(slot, time);

  return {
    login({ id, at, locale }: { id: string; at: number; locale: string }) {
      document.querySelector(`#${CSS.escape(id)}`)!.textContent = date(
        at,
        locale,
      );
    },
    status({
      id,
      updatedAt,
      expiresAt,
      locale,
    }: {
      id: string;
      updatedAt: number;
      expiresAt: number;
      locale: string;
    }) {
      const now = Date.now();
      const ago = relativeTime(updatedAt, now, locale, { style: "narrow" });
      document.querySelector(`#${CSS.escape(id)}`)!.textContent =
        now < expiresAt ? "" : ` · ${ago}`;
    },
    updated({
      id,
      updatedAt,
      locale,
      updated,
    }: {
      id: string;
      updatedAt: number;
      locale: string;
      updated: string;
    }) {
      const time = relativeTime(updatedAt, Date.now(), locale);
      document.querySelector(`#${CSS.escape(id)}-updated`)!.textContent = fill(
        updated,
        time,
      );
    },
    refresh({
      id,
      lockedUntil,
      refresh,
      refreshIn,
    }: {
      id: string;
      lockedUntil: number;
      refresh: string;
      refreshIn: string;
    }) {
      const remaining = Math.max(
        0,
        Math.ceil((lockedUntil - Date.now()) / 1000),
      );
      const text = remaining ? countdown(remaining) : refresh;
      const button = document.querySelector(`#${CSS.escape(id)}-button`)!;
      button.querySelector("[data-clock=countdown]")!.textContent = text;
      button.setAttribute(
        "aria-label",
        remaining ? fill(refreshIn, text) : refresh,
      );
      button.setAttribute("aria-disabled", String(remaining > 0));
    },
  };
}

type Clock = ReturnType<typeof createClock>;

// Before first paint, `__clock` writes the times cached HTML can't know, with
// the formatters React uses once mounted.
export const CLOCK_SCRIPT = `window.__clock = (${createClock})((${createRelativeTime})(), ${formatCountdown}, ${shortDate}, ${JSON.stringify(TIME_SLOT)});`;

// Only while hydrating, since a script React adds later never runs.
export function ClockScript<K extends keyof Clock>({
  run,
  args,
}: {
  run: K;
  args: Parameters<Clock[K]>[0];
}) {
  const hydrated = useHydrated();
  if (hydrated) return null;
  const json = JSON.stringify(args).replaceAll("<", "\\u003c");
  return (
    <script
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: `__clock.${run}(${json})` }}
    />
  );
}
