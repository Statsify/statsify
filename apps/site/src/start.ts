/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  createCsrfMiddleware,
  createIsomorphicFn,
  createMiddleware,
  createServerOnlyFn,
  createStart,
} from "@tanstack/react-start";
import { NO_STORE_EDGE, RETRY_AFTER_SECONDS } from "~/lib/cache";
import { captureServerError, ensureServerSentry } from "~/server/sentry.server";
import { redirectFor } from "~/lib/redirects";
import {
  sentryGlobalFunctionMiddleware,
  sentryGlobalRequestMiddleware,
} from "@sentry/tanstackstart-react";
import { siteConfig } from "~/server/config.server";

// The server-only branch keeps this import out of the browser entry.
const sentryMiddleware = createIsomorphicFn()
  .server(() => ({
    request: [sentryGlobalRequestMiddleware],
    function: [sentryGlobalFunctionMiddleware],
  }))
  .client(() => ({ request: [], function: [] }));

const sentryInit = createMiddleware({ type: "request" }).server(
  async ({ next }) => {
    await ensureServerSentry();
    return next();
  },
);

const redirects = createMiddleware({ type: "request" }).server(
  ({ request, next }) => {
    const url = new URL(request.url);
    const target = redirectFor(url.pathname, url.search);
    if (!target) return next();

    return new Response(null, {
      status: 301,
      headers: {
        Location: target,
        "Cache-Control": "public, max-age=3600",
        "CDN-Cache-Control": "max-age=86400",
      },
    });
  },
);

const publicOrigin = createServerOnlyFn(
  async () => new URL((await siteConfig()).publicUrl).origin,
);

/**
 * Server functions and POST requests are taken from the site's own pages only.
 * Browsers that send
 * `Sec-Fetch-Site` are judged on that; for the rest, `Origin` may also be
 * `site.publicUrl`'s, because behind a proxy or
 * tunnel that ends TLS the request reaches the app as `http://` while the page
 * was `https://`.
 */
const csrf = createCsrfMiddleware({
  filter: (ctx) =>
    ctx.handlerType === "serverFn" || ctx.request.method === "POST",
  origin: async (origin, { request }) =>
    origin === new URL(request.url).origin || origin === (await publicOrigin()),
});

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy": "frame-ancestors 'none'",
};

// Cloudflare would keep serving a cached error, so a 5xx or 429 is never
// cached.
const responseHeaders = createMiddleware({ type: "request" }).server(
  async ({ next, handlerType }) => {
    let response: Response;
    let result: Awaited<ReturnType<typeof next>> | undefined;

    try {
      result = await next();
      // Responses passed straight through from `fetch` have immutable headers,
      // so edit a copy.
      response = new Response(result.response.body, result.response);
    } catch (error) {
      if (handlerType === "serverFn") throw error;
      captureServerError(error);
      response = new Response(null, {
        status: 503,
        headers: { "Retry-After": String(RETRY_AFTER_SECONDS) },
      });
    }

    for (const [name, value] of Object.entries(SECURITY_HEADERS))
      response.headers.set(name, value);

    if (
      response.status >= 500 ||
      response.status === 429 ||
      handlerType === "serverFn"
    ) {
      for (const [name, value] of Object.entries(NO_STORE_EDGE))
        response.headers.set(name, value);
    }

    return result ? { ...result, response } : response;
  },
);

// The router would hand `/player/<name>.png` to the player page's `$name`.
const PLAYER_IMAGE = /^\/player\/([\w-]+)\.png$/;

const unfurlImages = createMiddleware({ type: "request" }).server(
  async ({ request, next }) => {
    const match = PLAYER_IMAGE.exec(new URL(request.url).pathname);
    if (!match) return next();

    const { playerImageByName } = await import("~/server/images.server");
    return playerImageByName(match[1]);
  },
);

export const startInstance = createStart(() => {
  const sentry = sentryMiddleware();

  return {
    requestMiddleware: [
      sentryInit,
      ...sentry.request,
      responseHeaders,
      redirects,
      csrf,
      unfurlImages,
    ],
    functionMiddleware: sentry.function,
  };
});
