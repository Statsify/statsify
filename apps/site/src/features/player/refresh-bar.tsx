/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  AUTO_UPDATE_AGE_MS,
  type AutoUpdate,
} from "@statsify/contract/refresh";
import { ClockScript, TIME_SLOT } from "~/lib/clock";
import { FLAT_BUTTON } from "~/components/ui/button";
import { Hint, useHint } from "~/components/ui/hint";
import { RefreshIcon } from "~/components/icons/refresh";
import { Turnstile } from "~/components/turnstile";
import { cn } from "~/lib/util";
import { formatCountdown, fullDate, relativeTime } from "~/i18n/format";
import {
  type ComponentProps,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { type ActionResult, BROWSER_TIMEOUT_MS } from "./player-actions";
import { useRevealOnOpen } from "./share-panel";
import { getRouteApi, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

const localeRoute = getRouteApi("/{-$locale}");

const META = "mc-crisp text-mc-1 text-mc-gray";

// Crawlers that run scripts would spend the Hypixel budget just by loading
// pages.
const BOT_AGENT = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;

// The history entries whose bar has decided on its automatic update.
const autoViews = new Set<string>();

type RefreshState =
  | { status: "idle" }
  | { status: "pending"; auto: boolean }
  // The last refresh worked: said once to screen readers, otherwise the same as
  // idle.
  | { status: "done" }
  | { status: "limited"; until: number; auto: boolean }
  | { status: "unavailable" }
  | { status: "error" };

let clockNow: number | undefined;
let clockTimer: ReturnType<typeof setTimeout> | undefined;
let clockDelay: number | undefined;
const clockListeners = new Map<() => void, number>();

function tick() {
  const now = Date.now();
  clockNow = now;
  for (const listener of clockListeners.keys()) listener();
  return now;
}

// A second Date.now() here could stop the clock while a countdown still shows
// 0:01.
function scheduleTick(now: number) {
  const counting = [...clockListeners.values()].some((until) => until > now);
  const delay = counting ? 1000 : 60_000;
  if (delay === clockDelay) return;

  clearTimeout(clockTimer);
  clockDelay = delay;
  clockTimer = setTimeout(() => {
    clockDelay = undefined;
    scheduleTick(tick());
  }, delay);
}

function subscribeClock(listener: () => void, until: number) {
  clockListeners.set(listener, until);
  // A caller joining a running clock would otherwise read its last tick, up to
  // a minute old.
  scheduleTick(tick());

  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size > 0) return;
    clearTimeout(clockTimer);
    clockDelay = undefined;
    clockNow = undefined;
  };
}

/**
 * The time from the page's one clock, which ticks each second while a caller's
 * countdown runs to `countdownUntil` and
 * each minute otherwise. `undefined` while hydrating, to match the HTML
 * `ClockScript` writes.
 */
export function useNow(countdownUntil = 0): number | undefined {
  const subscribe = useCallback(
    (listener: () => void) => subscribeClock(listener, countdownUntil),
    [countdownUntil],
  );
  return useSyncExternalStore(
    subscribe,
    () => (clockNow ??= Date.now()),
    () => undefined,
  );
}

interface RefreshOptions {
  updatedAt: number;
  expiresAt: number;
  refresh: (
    deadline: AbortSignal,
    auto: AutoUpdate | undefined,
    token: string | undefined,
  ) => Promise<ActionResult<unknown>>;
  /**
   * Once per page view, update a save older than 15 minutes (or past its
   * cooldown, when the search opened the page) by
   * itself. It fails quietly: a refusal counts down without the message, and
   * anything else leaves the button as it was.
   */
  auto?: boolean;
}

type Refresh = ReturnType<typeof useRefresh>;

// A refresh spends the shared Hypixel budget, so a click asks Turnstile first.
export function useRefresh({
  updatedAt,
  expiresAt,
  refresh,
  auto = false,
}: RefreshOptions) {
  const { turnstileSiteKey } = localeRoute.useLoaderData();
  const [state, setState] = useState<RefreshState>({ status: "idle" });
  const [verifying, setVerifying] = useState(false);
  const [autoVerifying, setAutoVerifying] = useState<AutoUpdate>();
  const [widgetFailed, setWidgetFailed] = useState(false);
  // The location once its page has rendered: during a navigation `location` is
  // already the next page's.
  const view = useRouterState({
    /* eslint-disable-next-line no-underscore-dangle --
     * the history entry's key, under TanStack's name */
    select: ({ resolvedLocation }) => resolvedLocation?.state.__TSR_key,
  });
  const searchedAt = useRouterState({
    select: ({ resolvedLocation }) => resolvedLocation?.state.searchedAt,
  });

  const lockedUntil = state.status === "limited" ? state.until : expiresAt;
  // A widget whose script didn't load stays broken until the page reloads, so
  // the button does too.
  const busy = verifying || widgetFailed || state.status === "pending";

  async function run(update: AutoUpdate | undefined, token?: string) {
    const auto = update !== undefined;
    setVerifying(false);
    setState({ status: "pending", auto });

    const deadline = AbortSignal.timeout(BROWSER_TIMEOUT_MS);
    let result: ActionResult<unknown>;

    try {
      result = await refresh(deadline, update, token);
    } catch {
      // A hung request reads as Hypixel not answering, as when the server's own
      // deadline runs out.
      setState(
        auto
          ? { status: "idle" }
          : { status: deadline.aborted ? "unavailable" : "error" },
      );
      return;
    }

    if (result.ok) {
      setState({ status: "done" });
      return;
    }

    if (result.code === "TOO_MANY_REQUESTS") {
      setState({
        status: "limited",
        until: Date.now() + result.retryAfter * 1000,
        auto,
      });
      return;
    }

    setState(
      auto
        ? { status: "idle" }
        : { status: result.code === "UNAVAILABLE" ? "unavailable" : "error" },
    );
  }

  const autoUpdate = useEffectEvent(() => {
    const now = Date.now();
    // Opened from the search, any save past its cooldown updates, as for a bot
    // command. A reload keeps history state,
    // so only a search made since this document loaded counts.
    const update: AutoUpdate =
      searchedAt !== undefined && searchedAt > performance.timeOrigin
        ? "searched"
        : "stale";
    const age = update === "searched" ? 0 : AUTO_UPDATE_AGE_MS;
    if (
      state.status === "pending" ||
      now < lockedUntil ||
      now - updatedAt < age
    )
      return;
    if (navigator.webdriver || BOT_AGENT.test(navigator.userAgent)) return;
    if (!turnstileSiteKey) return void run(update);
    setState({ status: "pending", auto: true });
    setAutoVerifying(update);
  });

  useEffect(() => {
    if (!auto || !view || autoViews.has(view)) return;
    autoViews.add(view);
    /* eslint-disable-next-line react/set-state-in-effect --
     * starting the update is the effect's outside work */
    autoUpdate();
  }, [auto, view]);

  return {
    updatedAt,
    lockedUntil,
    state,
    busy,
    widgetFailed,
    verification: verifying
      ? {
          siteKey: turnstileSiteKey,
          onToken: (token: string | undefined) => {
            if (token) return void run(undefined, token);
            // The widget failed or its token expired: the button comes back for
            // another try.
            setVerifying(false);
            setState({ status: "error" });
          },
          onLoadError: () => setWidgetFailed(true),
        }
      : undefined,
    autoVerification: autoVerifying
      ? {
          siteKey: turnstileSiteKey,
          onToken: (token: string | undefined) => {
            setAutoVerifying(undefined);
            if (token) void run(autoVerifying, token);
            else setState({ status: "idle" });
          },
        }
      : undefined,
    start() {
      if (busy || Date.now() < lockedUntil) return;
      if (turnstileSiteKey) setVerifying(true);
      else void run(undefined);
    },
  };
}

// Each component reads the clock, so its tick doesn't re-render the page.
function useCountdown(lockedUntil: number) {
  const now = useNow(lockedUntil);
  const remaining =
    now === undefined
      ? undefined
      : Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  return { now, remaining };
}

// Its parent must wrap, as a failure and the widget each take a line.
export function RefreshBar({
  className,
  ...options
}: RefreshOptions & { className?: string }) {
  const refresh = useRefresh(options);
  return <SharedRefreshBar refresh={refresh} className={className} />;
}

export function SharedRefreshBar({
  refresh,
  className,
}: {
  refresh: Refresh;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const {
    updatedAt,
    lockedUntil,
    state,
    widgetFailed,
    verification,
    autoVerification,
  } = refresh;
  const { now, remaining } = useCountdown(lockedUntil);
  const button = useRef<HTMLButtonElement>(null);
  const clockId = useId();

  let message: string | undefined;
  if (widgetFailed) message = t("player.notFound.verifyFailed");
  else if (state.status === "limited" && !state.auto && remaining)
    message = t("player.refreshLimited");
  else if (state.status === "unavailable")
    message = t("player.refreshUnavailable");
  else if (state.status === "error") message = t("player.refreshError");

  return (
    <>
      <div
        className={cn("flex flex-wrap items-center gap-x-2 gap-y-3", className)}
      >
        <p
          id={`${clockId}-updated`}
          className={cn(META, "min-w-0")}
          suppressHydrationWarning
        >
          {now === undefined ? (
            " "
          ) : (
            <UpdatedAt updatedAt={updatedAt} now={now} />
          )}
        </p>
        <RefreshButton ref={button} refresh={refresh} />
      </div>
      {verification && <Verification {...verification} button={button} />}
      {autoVerification && (
        <Turnstile {...autoVerification} invisible className="absolute" />
      )}
      <ClockScript
        run="updated"
        args={{
          id: clockId,
          updatedAt,
          locale: i18n.language,
          updated: t("player.updated", { time: TIME_SLOT }),
        }}
      />
      <output className="mc-crisp block basis-full text-mc-1 text-mc-red empty:hidden">
        {message}
      </output>
      <output className="sr-only">
        {state.status === "pending" && !state.auto && t("player.refreshing")}
        {state.status === "done" &&
          t("player.updated", {
            time: relativeTime(updatedAt, updatedAt, i18n.language),
          })}
      </output>
    </>
  );
}

// `aria-disabled`, not `disabled`, keeps its focus while it counts down.
export function RefreshButton({
  refresh,
  className,
  ref,
}: {
  refresh: Refresh;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const { t } = useTranslation();
  const clockId = useId();
  const { remaining } = useCountdown(refresh.lockedUntil);
  const disabled = refresh.busy || remaining === undefined || remaining > 0;

  let label = t("player.refresh");
  let countdown: string | undefined;
  if (refresh.state.status === "pending") label = t("player.refreshing");
  else if (remaining) {
    countdown = formatCountdown(remaining);
    label = t("player.refreshIn", { time: countdown });
  }

  const { props: hint, tooltip } = useHint(
    countdown === undefined ? undefined : label,
  );

  return (
    <>
      <button
        ref={ref}
        type="button"
        id={`${clockId}-button`}
        aria-label={label}
        aria-disabled={disabled}
        suppressHydrationWarning
        {...hint}
        onClick={refresh.start}
        className={cn(
          FLAT_BUTTON,
          "gap-2 px-2 text-mc-green aria-disabled:text-mc-gray aria-disabled:hover:bg-blackify-800",
          className,
        )}
      >
        <RefreshIcon className="size-4 shrink-0" />
        <span data-clock="countdown" suppressHydrationWarning>
          {countdown ?? label}
        </span>
      </button>
      <ClockScript
        run="refresh"
        args={{
          id: clockId,
          lockedUntil: refresh.lockedUntil,
          refresh: t("player.refresh"),
          refreshIn: t("player.refreshIn", { time: TIME_SLOT }),
        }}
      />
      {tooltip}
    </>
  );
}

// The mini header hides as the nametag shows, so focus moves to the bar.
function Verification({
  button,
  ...props
}: ComponentProps<typeof Turnstile> & {
  button: RefObject<HTMLButtonElement | null>;
}) {
  const id = useId();
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, [button]);
  useRevealOnOpen(id);

  // The profile card is narrower than the flexible widget's 300 px.
  return (
    <div id={id} className="flex basis-full justify-center">
      <Turnstile {...props} size="compact" />
    </div>
  );
}

// Only after mount, since the server knows neither the zone nor the screen.
export const savedDate = (updatedAt: number, locale: string) =>
  fullDate(updatedAt, locale, matchMedia("(width < 48rem)").matches);

/**
 * "Updated 17 minutes ago", with the save's full date on hover, focus or tap.
 * Not while hydrating, so the server's HTML
 * carries neither clock nor zone.
 */
export function UpdatedAt({
  updatedAt,
  now,
}: {
  updatedAt: number;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const text = t("player.updated", {
    time: relativeTime(updatedAt, now, i18n.language),
  });
  const date = savedDate(updatedAt, i18n.language);

  return (
    <Hint full={date} spoken={`${text}, ${date}`}>
      {text}
    </Hint>
  );
}
