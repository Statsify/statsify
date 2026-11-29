/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ClockScript } from "~/lib/clock";
import { Hint, Spoken } from "~/components/ui/hint";
import { relativeTime, shortDate } from "~/i18n/format";
import { useId } from "react";
import { useNow } from "./refresh-bar";
import { useTranslation } from "react-i18next";

const twoDigits = (value: number) => String(value).padStart(2, "0");

// ICU versions can differ on the space before AM/PM during hydration.
function loginText(ms: number): string {
  const date = new Date(ms);
  const hours = date.getUTCHours();
  const day = `${twoDigits(date.getUTCMonth() + 1)}/${twoDigits(date.getUTCDate())}/${twoDigits(date.getUTCFullYear() % 100)}`;
  return `${day}, ${twoDigits(hours % 12 || 12)}:${twoDigits(date.getUTCMinutes())} ${hours < 12 ? "AM" : "PM"}`;
}

export function LoginDate({
  ms,
  linked = false,
}: {
  ms: number;
  linked?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const id = useId();
  if (ms <= 0) return t("player.na");

  const utc = `${loginText(ms)} UTC`;
  // ClockScript fills in the visitor's time zone before first paint.
  const text = now === undefined ? utc : shortDate(ms, i18n.language);
  const ago =
    now === undefined ? undefined : relativeTime(ms, now, i18n.language);

  const time = (
    <time
      id={id}
      dateTime={new Date(ms).toISOString()}
      suppressHydrationWarning
    >
      {text}
    </time>
  );

  return (
    <>
      {linked ? (
        <Spoken full={ago && `${text}, ${ago}`}>{time}</Spoken>
      ) : (
        <Hint full={ago && `${ago} · ${utc}`} spoken={ago && `${text}, ${ago}`}>
          {time}
        </Hint>
      )}
      <ClockScript run="login" args={{ id, at: ms, locale: i18n.language }} />
    </>
  );
}
