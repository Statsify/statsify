/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { OpenAPILink } from "@orpc/openapi-client/fetch";
import minifiedContract from "@statsify/contract/minified";
import type { SiteClient } from "@statsify/contract";
import { createIsomorphicFn } from "@tanstack/react-start";
import { createORPCClient } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { rpcServerClient } from "~/server/rpc.server";

const getClient = createIsomorphicFn()
  .server(() => rpcServerClient)
  .client(
    // The browser link needs routes and error codes without the Zod schemas.
    (): SiteClient =>
      createORPCClient(
        new OpenAPILink(minifiedContract, { url: `${window.location.origin}/api/rpc` })
      )
  );

export const rpc = getClient();

export const orpc = createTanstackQueryUtils(rpc);
