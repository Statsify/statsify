/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PrestigePage } from "~/features/content/prestige-page";
import {
  TEXT_PAGE_CACHE,
  textPageHead,
} from "~/features/content/text-page-head";
import { cacheHeaders } from "~/lib/cache";
import { createFileRoute } from "@tanstack/react-router";
import { getPrestiges } from "~/features/content/content-data";

// Under `/prestiges/` so other games' level sheets can join it later.
export const Route = createFileRoute("/{-$locale}/prestiges/bedwars")({
  loader: () => getPrestiges(),
  staleTime: Infinity,
  head: ({ matches }) =>
    textPageHead({ key: "prestiges", path: "/prestiges/bedwars", matches }),
  headers: () => cacheHeaders(TEXT_PAGE_CACHE),
  component: PrestigesRoute,
});

function PrestigesRoute() {
  return <PrestigePage sheet={Route.useLoaderData()} />;
}
