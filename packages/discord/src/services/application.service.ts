/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { RestClient } from "tiny-discord";
import { Service } from "typedi";
import { parseDiscordResponse } from "#util/parse-discord-error";
import type { APIApplication } from "discord-api-types/v10";

@Service()
export class ApplicationService {
  readonly #rest: RestClient;

  constructor(rest: RestClient) {
    this.#rest = rest;
  }

  async get(): Promise<APIApplication> {
    const response = await this.#rest.get("/applications/@me");
    return parseDiscordResponse(response);
  }
}
