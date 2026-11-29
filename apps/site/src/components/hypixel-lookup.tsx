/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Button } from "~/components/ui/button";
import { Turnstile } from "~/components/turnstile";
import { formatCountdown } from "~/i18n/format";
import {
  type ActionResult,
  BROWSER_TIMEOUT_MS,
} from "~/features/player/player-actions";
import { useNow } from "~/features/player/refresh-bar";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const localeRoute = getRouteApi("/{-$locale}");

export type HypixelLookupAction<T> = (options: {
  data: { name: string; token?: string };
  signal: AbortSignal;
}) => Promise<ActionResult<T>>;

type LookupState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "unknown" }
  | { status: "unavailable" }
  | { status: "verification" }
  | { status: "error" }
  | { status: "limited"; until: number };

const FAILURE_STATUS = {
  NOT_FOUND: "unknown",
  UNAVAILABLE: "unavailable",
  VERIFICATION: "verification",
} as const;

const STATUS_MESSAGE: Partial<Record<LookupState["status"], string>> = {
  unavailable: "player.notFound.unavailable",
  verification: "player.notFound.verify",
  error: "player.notFound.error",
};

export function HypixelLookup<T>({
  name,
  lookup,
  onFound,
  unknown,
  turnstileSiteKey: siteKey,
}: {
  name: string;
  lookup: HypixelLookupAction<T>;
  onFound: (data: T) => void | Promise<void>;
  unknown: string;
  turnstileSiteKey?: string;
}) {
  const configured = localeRoute.useLoaderData().turnstileSiteKey;
  const turnstileSiteKey = siteKey ?? configured;
  const { t } = useTranslation();
  const [token, setToken] = useState<string>();
  const [widgetKey, setWidgetKey] = useState(0);
  const [widgetFailed, setWidgetFailed] = useState(false);
  // Load the widget only after someone interacts with the button.
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  const [state, setState] = useState<LookupState>({ status: "idle" });
  const until = state.status === "limited" ? state.until : 0;
  const now = useNow(until);
  const remaining =
    now === undefined ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
  const needsToken = turnstileSiteKey !== "" && token === undefined;
  const disabled =
    state.status === "pending" || (wanted && needsToken) || remaining > 0;

  async function run() {
    setState({ status: "pending" });

    const deadline = AbortSignal.timeout(BROWSER_TIMEOUT_MS);
    const result = await lookup({
      data: { name, token },
      signal: deadline,
    }).catch(() => undefined);

    // Turnstile tokens are single-use: a fresh widget for the next attempt.
    setToken(undefined);
    setWidgetKey((key) => key + 1);

    // A hung request reads as Hypixel not answering.
    if (!result) {
      setState({ status: deadline.aborted ? "unavailable" : "error" });
      return;
    }

    if (result.ok) {
      await onFound(result.data);
      // A compare page with both sides missing stays mounted for the other
      // side.
      setState({ status: "idle" });
      return;
    }

    if (result.code === "TOO_MANY_REQUESTS") {
      setState({
        status: "limited",
        until: Date.now() + result.retryAfter * 1000,
      });
      return;
    }

    setState({ status: FAILURE_STATUS[result.code] });
  }

  return (
    <div className="flex w-full max-w-100 flex-col items-center gap-3 self-center">
      {turnstileSiteKey && wanted && (
        <Turnstile
          key={widgetKey}
          siteKey={turnstileSiteKey}
          onToken={setToken}
          onLoadError={() => setWidgetFailed(true)}
          className="w-full"
        />
      )}
      <Button asChild variant="primary" className="w-full">
        <button
          type="button"
          disabled={disabled}
          onPointerEnter={want}
          onPointerDown={want}
          onFocus={want}
          onClick={() => {
            if (needsToken) want();
            else void run();
          }}
        >
          {state.status === "pending"
            ? t("player.notFound.lookingUp")
            : t("player.notFound.lookup")}
        </button>
      </Button>
      <LookupMessage
        state={state}
        remaining={remaining}
        widgetFailed={widgetFailed}
        unknown={unknown}
      />
    </div>
  );
}

function LookupMessage({
  state,
  remaining,
  widgetFailed,
  unknown,
}: {
  state: LookupState;
  remaining: number;
  widgetFailed: boolean;
  unknown: string;
}) {
  const { t } = useTranslation();
  const key = STATUS_MESSAGE[state.status];

  let message: string | undefined;
  if (widgetFailed) message = t("player.notFound.verifyFailed");
  else if (state.status === "unknown") message = unknown;
  else if (state.status === "limited" && remaining > 0) {
    message = t("player.notFound.limited", {
      time: formatCountdown(remaining),
    });
  } else if (key) message = t(key);

  return (
    <output className="mc-crisp block text-mc-1 text-mc-red text-center empty:hidden">
      {message}
    </output>
  );
}
