/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { AnyRouteMatch } from "@tanstack/react-router";
import type { LocaleData } from "~/i18n/locale-data";

export const SITE_NAME = "Statsify";

export interface SocialMetaOptions {
  origin: string;
  path: string;
  title?: string;
  description: string;
  image: string;
  imageSize?: { width: number; height: number };
  type?: "website" | "profile";
}

type Meta = NonNullable<AnyRouteMatch["meta"]>;

export function socialMeta({
  origin,
  path,
  title = SITE_NAME,
  description,
  image,
  imageSize,
  type = "website",
}: SocialMetaOptions): Meta {
  const url = new URL(path, origin).href;
  const imageUrl = new URL(image, origin).href;

  return [
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:type", content: type },
    { property: "og:url", content: url },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: imageUrl },
    ...(imageSize
      ? [
          { property: "og:image:width", content: String(imageSize.width) },
          { property: "og:image:height", content: String(imageSize.height) },
        ]
      : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: imageUrl },
  ];
}

// oEmbed discovery gives Discord the "Statsify" provider line above the title.
export function oembedLink(origin: string, path: string) {
  const url = new URL(path, origin).href;

  return {
    rel: "alternate",
    type: "application/json+oembed",
    href: `${origin}/oembed?${new URLSearchParams({ url, format: "json" })}`,
  };
}

export function canonicalLink(origin: string, path: string) {
  return { rel: "canonical", href: new URL(path, origin).href };
}

export function localeData(
  matches: { routeId: string; loaderData?: unknown }[],
): LocaleData | undefined {
  const match = matches.find(
    (candidate) => candidate.routeId === "/{-$locale}",
  );
  return match?.loaderData as LocaleData | undefined;
}
