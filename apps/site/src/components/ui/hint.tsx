/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type ComponentProps,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "~/lib/util";
import { createPortal } from "react-dom";

const GAP = 8;

export function Floating({
  anchor,
  className,
  style,
  ref: outer,
  ...props
}: { anchor: DOMRect } & ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; above: boolean }>();

  useLayoutEffect(() => {
    const { offsetWidth: width = 0, offsetHeight: height = 0 } =
      ref.current ?? {};
    const room = document.documentElement.clientWidth - width - GAP;
    setPlace({
      left: Math.max(
        GAP,
        Math.min(anchor.left + anchor.width / 2 - width / 2, room),
      ),
      above: anchor.top - height - GAP >= GAP,
    });
  }, [anchor]);
  const above = place?.above ?? true;

  // A portal, so no panel's clipped corners cut the box off.
  return createPortal(
    <div
      {...props}
      ref={(element) => {
        ref.current = element;
        if (typeof outer === "function") outer(element);
        else if (outer) outer.current = element;
      }}
      className={cn(
        "fixed z-100 bg-blackify-800 shadow-[4px_4px_0_rgb(0_0_0/0.84)]",
        className,
      )}
      style={{
        ...style,
        left: place?.left,
        top: above ? anchor.top - GAP : anchor.bottom + GAP,
        translate: above ? "0 -100%" : undefined,
        visibility: place ? undefined : "hidden",
      }}
    />,
    document.body,
  );
}

function Tooltip({
  text,
  anchor,
  ...props
}: { text: string; anchor: DOMRect } & Pick<
  ComponentProps<"div">,
  "onPointerEnter" | "onPointerLeave"
>) {
  // The element carries the full text for screen readers.
  return (
    <Floating
      anchor={anchor}
      aria-hidden
      {...props}
      className="px-2 py-1 text-mc-1 whitespace-nowrap text-mc-white"
    >
      {text}
    </Floating>
  );
}

// Long enough for the mouse to cross the gap onto the tooltip.
const LEAVE_MS = 150;

export function useHint(
  text: string | undefined,
  anchor: (element: HTMLElement) => Element = (element) => element,
) {
  const [shown, setShown] = useState<{
    element: Element;
    anchor: DOMRect;
  } | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = (target: HTMLElement) => {
    clearTimeout(leaving.current);
    const element = anchor(target);
    setShown({ element, anchor: element.getBoundingClientRect() });
  };
  const hide = () => {
    clearTimeout(leaving.current);
    setShown(null);
  };
  const leave = () => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setShown(null), LEAVE_MS);
  };

  useEffect(() => () => clearTimeout(leaving.current), []);

  useEffect(() => {
    if (!shown) return;

    const close = () => setShown(null);
    const outside = (event: globalThis.PointerEvent) => {
      if (!shown.element.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    addEventListener("scroll", close, { capture: true, passive: true });
    addEventListener("resize", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      removeEventListener("scroll", close, { capture: true });
      removeEventListener("resize", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [shown]);

  return {
    props:
      text === undefined
        ? {}
        : {
            onPointerEnter: (event: PointerEvent<HTMLElement>) =>
              event.pointerType === "mouse" && show(event.currentTarget),
            onPointerLeave: (event: PointerEvent<HTMLElement>) =>
              event.pointerType === "mouse" && leave(),
            onFocus: (event: FocusEvent<HTMLElement>) =>
              event.currentTarget.matches(":focus-visible") &&
              show(event.currentTarget),
            onBlur: hide,
          },
    tooltip: text !== undefined && shown && (
      <Tooltip
        text={text}
        anchor={shown.anchor}
        onPointerEnter={() => clearTimeout(leaving.current)}
        onPointerLeave={leave}
      />
    ),
    toggle: (element: HTMLElement) => (shown ? hide() : show(element)),
  };
}

export function Spoken({
  full,
  children,
}: {
  full?: string;
  children: ReactNode;
}) {
  if (full === undefined) return children;

  return (
    <>
      <span aria-hidden>{children}</span>
      <span className="sr-only">{full}</span>
    </>
  );
}

export function Hint({
  full,
  spoken = full,
  children,
}: {
  full?: string;
  spoken?: string;
  children: ReactNode;
}) {
  const { props, tooltip, toggle } = useHint(full);
  // A mouse already showed it on hover, so its click mustn't toggle it off
  // again.
  const pointer = useRef<string>(undefined);

  if (full === undefined) return children;

  return (
    <>
      <button
        type="button"
        // Browsers drop a button's text shadow, so it inherits the text's
        // around it.
        // The tap area reaches past the text, so a finger can hit a 10 px
        // abbreviation.
        className="relative cursor-help [text-shadow:inherit] after:absolute after:-inset-x-2 after:-inset-y-4"
        {...props}
        onPointerDown={(event) => (pointer.current = event.pointerType)}
        onClick={(event) => {
          if (pointer.current !== "mouse") toggle(event.currentTarget);
          pointer.current = undefined;
        }}
      >
        <Spoken full={spoken}>{children}</Spoken>
      </button>
      {tooltip}
    </>
  );
}
