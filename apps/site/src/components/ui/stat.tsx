/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Link } from "@tanstack/react-router";
import { cn } from "~/lib/util";
import { useTranslation } from "react-i18next";
import type { CSSProperties, ReactNode } from "react";

// The link needs a positioned ancestor for its full-cell focus outline.
export const STAT_LINK =
  "outline-none after:absolute after:-inset-1 hover:after:bg-white/10 focus-visible:after:outline-2 focus-visible:after:outline-white/60";

export function Hidden() {
  const { t } = useTranslation();
  return <span className="text-mc-gray">{t("default:stats.hidden")}</span>;
}

// Cells render `<dt>` and `<dd>`, so they go inside a `<dl>`.
export function StatCell({
  label,
  value,
  color = "text-mc-white",
  style,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  color?: string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-end gap-1 text-center",
        color,
        className,
      )}
      style={style}
    >
      <dt className="line-clamp-2 max-w-full text-mc-1 text-balance wrap-break-word">
        {label}
      </dt>
      <dd className="max-w-full text-mc-2">{value}</dd>
    </div>
  );
}

export function InlineStat({
  label,
  value,
  color = "text-mc-white",
  style,
  className,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div
      className={cn("flex min-w-0 items-baseline gap-1 text-mc-1", className)}
    >
      <dt className="shrink-0 text-mc-gray after:content-[':']">{label}</dt>
      <dd className={cn("min-w-0 truncate", color)} style={style}>
        {value}
      </dd>
    </div>
  );
}

export function LeaderboardLink({
  field,
  username,
  stat,
  children,
}: {
  field: string;
  username: string;
  stat: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <Link
      to="/{-$locale}/leaderboards/$field"
      params={{ field }}
      search={{ around: username }}
      className={STAT_LINK}
    >
      {children}
      <span className="sr-only"> {t("game.leaderboard", { stat })}</span>
    </Link>
  );
}
