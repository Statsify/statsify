/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type PageText, pageMeta } from "~/lib/social-meta";
import { SANS_PRELOAD } from "~/lib/fonts";

// Kept apart from text-page.tsx, since every first load carries what `head()`
// imports.

export const TEXT_PAGE_CACHE =
  "max-age=3600, stale-while-revalidate=86400, stale-if-error=86400";

export const textPageHead = ({
  matches,
  ...page
}: {
  matches: { routeId: string; loaderData?: unknown }[];
  path: string;
  trail?: string;
} & PageText) => ({
  meta: pageMeta(matches, { ...page, image: "/images/og-home.png" }),
  links: [SANS_PRELOAD],
});
