/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { OpenAPILink } from "@orpc/openapi/fetch";
import minifiedContract from "@statsify/contract/minified";
import type { SiteClient } from "@statsify/contract/site";
import { decodeErrorResponse } from "@statsify/contract/site/errors";
import { createIsomorphicFn } from "@tanstack/react-start";
import { ORPCError, createORPCClient } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { rpcServerClient } from "~/server/rpc.server";

const getClient = createIsomorphicFn()
  .server(() => rpcServerClient)
  .client(
    (): SiteClient =>
      createORPCClient(
        new OpenAPILink(minifiedContract, {
          url: "/api/rpc",
          errorResponseBodyDecoder: decodeErrorResponse,
        })
      )
  );

export const rpc = getClient();

export const orpc = createTanstackQueryUtils(rpc);

export const orNull = <T>(call: Promise<T>, codes: string[] = ["NOT_FOUND"]): Promise<T | null> =>
  call.catch((error: unknown) => {
    if (error instanceof ORPCError && codes.includes(error.code)) return null;
    throw error;
  });
