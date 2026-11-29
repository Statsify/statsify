/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

const SIZES = [
  ["mc-crisp-1", 1],
  ["mc-crisp-1-5", 1.5],
  ["mc-crisp-2", 2],
  ["mc-crisp-3", 3],
  ["mc-crisp-4", 4],
  ["mc-crisp-7", 7],
] as const;

const SNAP_SIZE = 1.25;

// The font pixel, in CSS px, that `text-mc-snap-*` at `size` takes on a screen.
function snappedPixel(size: number, ratio: number) {
  const screen = size * ratio;
  const even = 2 * Math.round(screen / 2);
  // Symbols are drawn in half pixels, so an even count within a quarter wins.
  const pixels =
    Math.abs(even - screen) <= screen / 4 ? even : Math.round(screen);
  return pixels / ratio;
}

// At about one screen pixel per font pixel, forced alpha drops half pixels.
const SCREEN_SCRIPT = `(function fit() {
  const snappedPixel = ${snappedPixel};
  const ratio = devicePixelRatio;
  const snap = snappedPixel(${SNAP_SIZE}, ratio);
  document.documentElement.style.setProperty("--mc-device-pixel", 1 / ratio + "px");
  document.documentElement.style.setProperty("--mc-snap-${SNAP_SIZE}", snap + "px");

  for (const offset of document.querySelectorAll("#mc-crisp-snap feOffset")) {
    offset.setAttribute("dx", snap);
    offset.setAttribute("dy", snap);
  }

  for (const filter of document.querySelectorAll("filter[data-px]")) {
    const screen = (filter.id === "mc-crisp-snap" ? snap : Number(filter.dataset.px)) * ratio;
    for (const alpha of filter.querySelectorAll("feFuncA")) alpha.setAttribute("type", screen < 1.25 ? "identity" : "discrete");
  }

  matchMedia("(resolution: " + ratio + "dppx)").addEventListener("change", fit, { once: true });
})()`;

// A text-shadow would blend into the edges, so the filter draws the shadow.
export function CrispTextFilters() {
  return (
    <>
      <svg aria-hidden width="0" height="0" className="absolute">
        <defs>
          {SIZES.map(([id, offset]) => (
            <CrispFilter key={id} id={id} offset={offset} />
          ))}
          <CrispFilter id="mc-crisp-snap" offset={1} />
        </defs>
      </svg>
      <script
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SCREEN_SCRIPT }}
      />
    </>
  );
}

function CrispFilter({ id, offset }: { id: string; offset: number }) {
  return (
    <filter
      id={id}
      data-px={offset}
      x="-20%"
      y="-40%"
      width="150%"
      height="190%"
      colorInterpolationFilters="sRGB"
    >
      {/* A pixel is on from 3/8 covered, so half-pixel strokes survive at
          1.25×. */}
      <feComponentTransfer in="SourceGraphic" result="text">
        <feFuncA
          type="discrete"
          tableValues="0 0 0 1 1 1 1 1"
          suppressHydrationWarning
        />
      </feComponentTransfer>
      <feOffset
        in="text"
        dx={offset}
        dy={offset}
        result="moved"
        suppressHydrationWarning
      />
      <feComponentTransfer in="moved" result="shadow">
        <feFuncR type="linear" slope="0.25" />
        <feFuncG type="linear" slope="0.25" />
        <feFuncB type="linear" slope="0.25" />
        <feFuncA
          type="discrete"
          tableValues="0 0 0 1 1 1 1 1"
          suppressHydrationWarning
        />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="shadow" />
        <feMergeNode in="text" />
      </feMerge>
    </filter>
  );
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("snappedPixel", () => {
    it("should keep 16 px on 1× and 2× screens", () => {
      expect(snappedPixel(1.25, 1)).toBe(1);
      expect(snappedPixel(1.25, 2)).toBe(1);
    });

    it("should take an even count of screen pixels on phones", () => {
      expect(snappedPixel(1.25, 3)).toBe(4 / 3);
      expect(snappedPixel(1.25, 2.625)).toBe(4 / 2.625);
      expect(snappedPixel(1.25, 1.75)).toBe(2 / 1.75);
    });
  });
}
