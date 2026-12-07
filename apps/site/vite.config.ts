/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nitro } from "nitro/vite";
import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

// The router generator puts a blank line between entries, so the license
// comment is one entry.
const LICENSE_HEADER = [
  [
    "/**",
    " * Copyright (c) Statsify",
    " *",
    " * This source code is licensed under the GNU AGPL v3 or later license found in the",
    " * LICENSE file in the root directory of this source tree.",
    " * https://github.com/Statsify/statsify/blob/main/LICENSE",
    " */",
  ].join("\n"),
  "/* eslint-disable */",
  "// @ts-nocheck",
];

// Files in `public/` are not hashed, so they get a day at the edge and in
// browsers.
const STATIC_ASSETS = { headers: { "cache-control": "public, max-age=86400" } };
// After the day, a browser uses its copy of a font while it revalidates it,
// so the root's `FONT_HOLD` doesn't wait on a 304 on a return visit.
const FONTS = {
  headers: {
    "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
  },
};

// Both are harmless here: "use client" lines and Nitro's unnamed chunks.
const IGNORED_LOGS = new Set(["MODULE_LEVEL_DIRECTIVE", "MISSING_CODE_SPLITTING_GROUP_DEBUG_NAME"]);

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  // The deploy uploads these to Sentry, and browsers never get pointed at them.
  build: {
    sourcemap: "hidden",
  },
  // Nitro's build keeps the package's piscina import out of the bundle
  // (`traceDeps` below), where Vite's SSR build would inline it.
  ssr: {
    external: ["@statsify/profiles"],
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      srcDirectory: "src",
      router: {
        routeTreeFileHeader: LICENSE_HEADER,
        // The default keeps `pendingComponent` in the route file, which every
        // page loads.
        codeSplittingOptions: {
          defaultBehavior: [
            ["component"],
            ["pendingComponent"],
            ["errorComponent"],
            ["notFoundComponent"],
          ],
        },
      },
    }),
    viteReact(),
    nitro({
      // Checks the config and starts the render pool at boot, marks every
      // response noindex on a staging deploy (static
      // files too), and closes the pool, Redis and Sentry on shutdown, so
      // SIGINT and SIGTERM end the process.
      plugins: [
        "./src/server/startup.plugin.ts",
        "./src/server/robots.plugin.ts",
        "./src/server/shutdown.plugin.ts",
      ],
      routeRules: {
        "/fonts/**": FONTS,
        "/backgrounds/**": STATIC_ASSETS,
        "/games/**": STATIC_ASSETS,
        "/icons/**": STATIC_ASSETS,
        "/logos/**": STATIC_ASSETS,
        "/images/**": STATIC_ASSETS,
        "/favicon.ico": STATIC_ASSETS,
        "/apple-touch-icon.png": STATIC_ASSETS,
      },
      rolldownConfig: {
        onLog(level, log, handler) {
          if (!IGNORED_LOGS.has(log.code ?? "")) handler(level, log);
        },
      },
      compressPublicAssets: { brotli: true, gzip: true },
      // Piscina starts its workers from its own `dist/worker.js`, which
      // bundling it would leave behind.
      traceDeps: ["piscina"],
    }),
    sentryVitePlugin({
      release: { name: process.env.VITE_SENTRY_RELEASE },
      sourcemaps: { filesToDeleteAfterUpload: [".output/public/**/*.map"] },
      telemetry: false,
    }),
  ],
});
