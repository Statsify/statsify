/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { oc, type } from "@orpc/contract";
import { openapi } from "@orpc/openapi";

type HealthBody<S extends string> = {
  mongo: { status: S };
  redis: { status: S };
};

export const home = {
  root: oc
    .meta(openapi({ method: "GET", path: "/" }))
    .output(type<{ version: string; uptime: number }>()),

  health: oc
    .meta(openapi({ method: "GET", path: "/healthz", outputStructure: "detailed" }))
    .output(
      type<
        { status: 200; body: HealthBody<"up"> } | { status: 503; body: HealthBody<"up" | "down"> }
      >()
    ),
};
