/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Hint, Spoken, useHint } from "./hint";
import { Link } from "@tanstack/react-router";
import { cn } from "~/lib/util";
import { useExactNumber, useNumberFormat } from "~/i18n/use-number-format";
import { useTranslation } from "react-i18next";
import { type CSSProperties, Fragment, type ReactNode } from "react";

export const glossaryKey = (label: string) =>
  label.slice(label.lastIndexOf(".") + 1);

export function useStatName(): (label: string) => string | undefined {
  const { t, i18n } = useTranslation();

  return (label) => {
    const key = `default:glossary.${glossaryKey(label)}.name`;
    return i18n.exists(key) ? t(key) : undefined;
  };
}

export function Difference({
  value,
  suffix,
  className,
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const n = useNumberFormat(true);

  return (
    <span
      className={cn(
        "ms-2 text-mc-1",
        value > 0 ? "text-mc-green" : "text-mc-red",
        className,
      )}
    >
      {value > 0 ? "+" : "-"}
      {n(Math.abs(value))}
      {suffix}
    </span>
  );
}

export function StatNumber({
  value,
  trim = false,
  linked = false,
}: {
  value: number;
  trim?: boolean;
  linked?: boolean;
}) {
  const n = useNumberFormat(trim);
  const exact = useExactNumber();
  const Short = linked ? Spoken : Hint;
  return <Short full={exact(value)}>{n(value)}</Short>;
}

/**
 * For a link that makes a whole stat (or panel) clickable: it stretches over
 * its nearest `relative` ancestor, and 6 px
 * past its top and bottom so a stat cell is a 44 px target, which lightens on
 * hover and while pressed and shows the
 * keyboard focus, inside its edge, since the box around it clips anything past
 * its own. The text keeps its color and
 * gets no underline.
 */
export const STAT_LINK =
  "focus-ring-none after:absolute after:-inset-x-1 after:-inset-y-1.5 hover:after:bg-white/10 active:after:bg-white/10 focus-visible:after:focus-ring-inset";

/** A stat the player hides in Hypixel's API settings. */
export function Hidden() {
  const { t } = useTranslation();
  return <span className="text-mc-gray">{t("default:stats.hidden")}</span>;
}

// Even widths keep centered Minecraft 24 text off half pixels, which blur.
export const SNAP_LARGE =
  "lg:w-[calc-size(fit-content,round(up,size,2px))] lg:text-start";

// Each word gets its own even box, so a wrapped title stays on whole pixels.
function SnappedLabel({ label }: { label: string }) {
  return label.split(" ").map((word, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span className={cn("lg:inline-block", SNAP_LARGE)}>{word}</span>
    </Fragment>
  ));
}

// Cells render `<dt>` and `<dd>`, so they go inside a `<dl>`.
export function StatCell({
  label,
  value,
  info,
  color = "text-mc-white",
  style,
  large = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  info?: ReactNode;
  color?: string;
  /** For a color with no theme class (a card's `§#rrggbb`). */
  style?: CSSProperties;
  large?: boolean;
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
      <dt
        className={cn(
          "line-clamp-2 max-w-full text-mc-1 text-balance wrap-break-word",
          large &&
            "lg:w-[calc-size(fit-content,round(up,size,2px))] lg:text-mc-1.5",
        )}
      >
        {large && typeof label === "string" ? (
          <SnappedLabel label={label} />
        ) : (
          label
        )}
      </dt>
      {/* A `<dl>` holds only terms and details, so the control goes in the
          `<dd>`. */}
      <dd
        className={cn(
          "max-w-full text-mc-2",
          large && cn("lg:text-mc-3", SNAP_LARGE),
        )}
      >
        <span className="mc-crisp">{value}</span>
        {info}
      </dd>
    </div>
  );
}

export function InlineStat({
  label,
  value,
  color = "text-mc-white",
  style,
  large = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  color?: string;
  style?: CSSProperties;
  large?: boolean;
  className?: string;
}) {
  // The row is an even box (`SNAP_LARGE`), and its label and value whole
  // pixels, so the value starts on one too.
  const snap = large && "lg:w-[calc-size(fit-content,round(up,size,1px))]";

  return (
    <div
      className={cn(
        "flex min-w-0 items-baseline gap-1 text-mc-1",
        large && cn("lg:max-w-full lg:text-mc-1.5", SNAP_LARGE),
        className,
      )}
    >
      <dt
        className={cn(
          "mc-crisp shrink-0 text-mc-gray after:content-[':']",
          snap,
        )}
      >
        {label}
      </dt>
      {/* Room inside the clip for a Hint's focus ring, its hard shadow and its
          44 px tap area: 10 px past a short value
          and 18 px over and under a 10 px line. */}
      <dd
        className={cn(
          "mc-crisp -mx-2.5 -my-4.5 min-w-0 truncate px-2.5 py-4.5",
          snap,
          color,
        )}
        style={style}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * The stat's leaderboard, opened at the player's row. The link covers the whole
 * (`relative`) stat cell; its name says
 * where it goes.
 */
export function LeaderboardLink({
  field,
  username,
  stat,
  full,
  exact,
  children,
}: {
  field: string;
  username: string;
  stat: string;
  full?: string;
  exact?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  // Over the whole cell the link covers, not just its text.
  const { props, tooltip } = useHint(
    [full, exact].filter(Boolean).join(": ") || undefined,
    (link) => link.closest(".relative") ?? link,
  );

  return (
    <>
      <Link
        to="/{-$locale}/leaderboards/$field"
        params={{ field }}
        search={{ around: username }}
        className={STAT_LINK}
        {...props}
      >
        <span className="mc-crisp">{children}</span>
        <span className="sr-only">
          {" "}
          {t("game.leaderboard", { stat: full ?? stat })}
        </span>
      </Link>
      {tooltip}
    </>
  );
}
