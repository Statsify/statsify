/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

"use client";

import { type RefObject, useEffect, useMemo, useState } from "react";

export function useMeasure<T extends HTMLElement>(ref: RefObject<T | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  // This must check for window since ResizeObserver only exists on the web
  const observer = useMemo(
    () =>
      typeof window !== "undefined" && window.ResizeObserver
        ? new ResizeObserver((entries) => setSize(entries[0].contentRect))
        : undefined,
    []
  );

  useEffect(() => {
    if (!ref.current) return;
    const element = ref.current;
    observer?.observe(element);
    return () => observer?.unobserve(element);
  }, [observer, ref]);

  return size;
}
