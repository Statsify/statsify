/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["./apps/*/vitest.config.ts", "./packages/*/vitest.config.ts"],
    // Tests never import these, so `--changed` can't tell which tests they affect
    forceRerunTriggers: [
      "**/package.json",
      "**/{vitest,vite}.config.*",
      "**/pnpm-lock.yaml",
      "**/.swcrc",
      "**/vitest.shared.ts",
      "**/vite.swc.ts",
    ],
  },
});
