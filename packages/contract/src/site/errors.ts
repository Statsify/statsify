/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  COMMON_ERROR_STATUSES,
  type ORPCErrorCode,
  type StandardLazyResponse,
  createORPCErrorFromJson,
} from "@orpc/client";

const CODES_BY_STATUS = new Map<number, ORPCErrorCode>(
  Object.entries(COMMON_ERROR_STATUSES).map(([code, status]) => [status, code])
);

const ENVELOPE_KEYS = new Set(["statusCode", "error", "message"]);

const SITE_ERROR_CODES = new Set<ORPCErrorCode>([
  "NOT_FOUND",
  "SERVICE_UNAVAILABLE",
  "TOO_MANY_REQUESTS",
]);

// The API's errors are `{ ...data, statusCode, error, message }`, not oRPC's error JSON.
export function decodeErrorResponse(
  body: unknown,
  response: StandardLazyResponse,
  defaultError: () => Error
): Error {
  const code = CODES_BY_STATUS.get(response.status);
  if (code === undefined || typeof body !== "object" || body === null) return defaultError();

  const { message } = body as { message?: unknown };
  const data = Object.fromEntries(Object.entries(body).filter(([key]) => !ENVELOPE_KEYS.has(key)));

  return createORPCErrorFromJson({
    defined: SITE_ERROR_CODES.has(code),
    code,
    message: typeof message === "string" ? message : "",
    data: Object.keys(data).length > 0 ? data : undefined,
  });
}
