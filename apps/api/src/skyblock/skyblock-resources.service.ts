/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type MayorView, toMayorView } from "@statsify/skyblock";
import { getTerm } from "@statsify/skyblock/display";
import type { APIData } from "@statsify/util";
import type { Copy, SkyBlockCopiesService } from "./skyblock-copies.service.ts";
import type { HypixelService } from "#hypixel";

const ELECTION_KEY = "skyblock:resource:election";
const BINGO_KEY = "skyblock:resource:bingo";

const ELECTION_MAX_AGE = 30 * 60_000;
const BINGO_MAX_AGE = 30 * 60_000;

// Hypixel can still send the last mayor after its term ends.
const isOutdated = ({ value, fetchedAt }: Copy<MayorView>) =>
  getTerm(value, fetchedAt) !== undefined && getTerm(value, Date.now()) === undefined;

export class SkyBlockResourcesService {
  #mayor?: Copy<MayorView>;
  #bingo?: Copy<APIData>;

  readonly #hypixelService: HypixelService;
  readonly #copiesService: SkyBlockCopiesService;

  constructor(hypixelService: HypixelService, copiesService: SkyBlockCopiesService) {
    this.#hypixelService = hypixelService;
    this.#copiesService = copiesService;
  }

  async getMayor(): Promise<MayorView | undefined> {
    this.#mayor = await this.#copiesService.get(
      ELECTION_KEY,
      ELECTION_MAX_AGE,
      () => this.#hypixelService.getSkyBlockElection().then(toMayorView),
      this.#mayor,
      isOutdated
    );

    return this.#mayor?.value;
  }

  async getBingo(): Promise<APIData | undefined> {
    this.#bingo = await this.#copiesService.get(
      BINGO_KEY,
      BINGO_MAX_AGE,
      () => this.#hypixelService.getSkyBlockBingoResource(),
      this.#bingo
    );

    return this.#bingo?.value;
  }
}
