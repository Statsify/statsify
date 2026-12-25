/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type MayorView, getTerm, toMayorView } from "@statsify/skyblock";
import { minutesToMilliseconds } from "date-fns";
import type { APIData } from "@statsify/util";
import type { Copy, SkyBlockCopiesService } from "./skyblock-copies.service.ts";
import type { HypixelService } from "#hypixel";

const ELECTION_KEY = "skyblock:resource:election";
const BINGO_KEY = "skyblock:resource:bingo";

const RESOURCE_MAX_AGE = minutesToMilliseconds(30);

const isExpired = (fetchedAt: number) => Date.now() - fetchedAt > RESOURCE_MAX_AGE;

// Hypixel can still send the last mayor after its term ends.
const isMayorOutdated = ({ value, fetchedAt }: Copy<MayorView>) =>
  isExpired(fetchedAt) ||
  (getTerm(value, fetchedAt) !== undefined && getTerm(value, Date.now()) === undefined);

const isBingoOutdated = ({ value, fetchedAt }: Copy<APIData>) =>
  isExpired(fetchedAt) || (fetchedAt < value.end && value.end <= Date.now());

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
    this.#mayor = await this.#copiesService.get(ELECTION_KEY, {
      maxAge: RESOURCE_MAX_AGE,
      fetch: () => this.#hypixelService.getSkyBlockElection().then(toMayorView),
      last: this.#mayor,
      isOutdated: isMayorOutdated,
    });

    return this.#mayor?.value;
  }

  async getBingo(): Promise<APIData | undefined> {
    this.#bingo = await this.#copiesService.get(BINGO_KEY, {
      maxAge: RESOURCE_MAX_AGE,
      fetch: () => this.#hypixelService.getSkyBlockBingoResource(),
      last: this.#bingo,
      isOutdated: isBingoOutdated,
    });

    return this.#bingo?.value;
  }
}
