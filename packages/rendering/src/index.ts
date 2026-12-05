/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export * from "./colors/index.ts";
export * from "./canvas.ts";
export * from "./font/index.ts";
export * from "./hooks/index.ts";
export * from "./jsx/index.ts";
export * from "./intrinsics/index.ts";

import type * as JSXInternal from "./jsx/index.ts";

declare global {
  namespace JSX {
    type IntrinsicElements = JSXInternal.IntrinsicProps;

    type Element = JSXInternal.ElementNode;

    type Children<T = Element> = JSXInternal.Children<T>;

    type Measurement = JSXInternal.Measurement;

    interface ElementChildrenAttribute {
      children: object;
    }
  }
}
