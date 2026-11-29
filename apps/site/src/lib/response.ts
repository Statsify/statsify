/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { NO_STORE_EDGE } from "./cache";
import { createIsomorphicFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";

export const missingPlayerResponse = createIsomorphicFn()
  .server(() => {
    setResponseHeaders(new Headers(NO_STORE_EDGE));
  })
  .client(() => undefined);

export { missingPlayerResponse as cacheNotFoundResponse };
