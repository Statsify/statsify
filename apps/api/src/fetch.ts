/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { fetch, Response, type RequestInit } from "undici";
import { err, ok, ResultAsync, safeTry } from "neverthrow";

export const TransportErrorKind = {
  Network: "Network",
  JsonParse: "JsonParse",
};

export type TransportErrorKind = (typeof TransportErrorKind)[keyof typeof TransportErrorKind];

export class TransportError extends Error {
  kind: TransportErrorKind;

  constructor(kind: TransportErrorKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.kind = kind;
  }

  static network(cause?: unknown): TransportError {
    return new TransportError(TransportErrorKind.Network, "Network request failed", { cause });
  }

  static jsonParse(cause?: unknown): TransportError {
    return new TransportError(
      TransportErrorKind.JsonParse,
      "Failed to parse request body as JSON",
      { cause }
    );
  }
}

const safeFetch = ResultAsync.fromThrowable(fetch, TransportError.network);
const safeResponseJson = ResultAsync.fromThrowable(
  (response: Response) => response.json(),
  TransportError.jsonParse
);

export function fetchJson<E>(
  url: string | URL,
  init: RequestInit & { mapHttpError: (response: Response) => E | Promise<E> }
): ResultAsync<APIData, TransportError | E> {
  return safeTry(async function* () {
    const response = yield* safeFetch(url, init);

    if (!response.ok) {
      const error = await init.mapHttpError(response);
      return err(error);
    }

    const body = yield* safeResponseJson(response);

    return ok(body as APIData);
  });
}
