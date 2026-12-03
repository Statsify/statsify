/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  PlayerNotFoundException,
  SessionNotFoundException,
} from "@statsify/api-client";
import { type Circular, flatten, normalizeUuid } from "@statsify/util";
import {
  Inject,
  Injectable,
  UnauthorizedException,
  forwardRef,
} from "@nestjs/common";
import { InjectModel } from "@m8a/nestjs-typegoose";
import {
  Player,
  User,
  createHistoricalPlayer,
  deserialize,
  serialize,
} from "@statsify/schemas";
import { PlayerService } from "#player";
import { Session } from "./session.model.js";
import type { ReturnModelType } from "@typegoose/typegoose";

type PlayerModel = ReturnModelType<typeof Player>;

export function getSessionStart(sessionReset: number | undefined): number | undefined {
  return sessionReset === undefined ? undefined : sessionReset * 1000;
}

@Injectable()
export class SessionService {
  readonly #playerService: Circular<PlayerService>;
  readonly #sessionModel: PlayerModel;
  readonly #userModel: ReturnModelType<typeof User>;

  constructor(
    @Inject(forwardRef(() => PlayerService))
    playerService: Circular<PlayerService>,
    @InjectModel(Session) sessionModel: PlayerModel,
    @InjectModel(User) userModel: ReturnModelType<typeof User>
  ) {
    this.#playerService = playerService;
    this.#sessionModel = sessionModel;
    this.#userModel = userModel;
  }

  async getAndReset(tag: string) {
    const player = await this.#playerService.get(tag, CacheLevel.LIVE);
    if (!player) throw new PlayerNotFoundException();
    return this.resetPlayer(player);
  }

  /**
   *
   * @param player The player data to reset
   * @returns The flattened player data
   */
  async resetPlayer(player: Player) {
    const flatPlayer = flatten(player);
    flatPlayer.sessionReset = Math.round(Date.now() / 1000);

    const doc = serialize(Player, flatPlayer);

    await this.#sessionModel.replaceOne({ uuid: doc.uuid }, doc, { upsert: true }).lean().exec();

    return deserialize(Player, flatPlayer);
  }

  async get(
    tag: string,
    userUuid?: string
  ): Promise<Player | null> {
    const player = await this.#playerService.get(tag, CacheLevel.CACHE_ONLY, {
      uuid: true,
      displayName: true,
    });

    if (!player) throw new PlayerNotFoundException();

    let oldPlayer = await this.getStored(player.uuid);

    let isNew = false;

    if (!oldPlayer && userUuid !== player.uuid) throw new SessionNotFoundException(player.uuid, player.displayName);

    const newPlayer = await this.#playerService.get(player.uuid, CacheLevel.LIVE);

    if (!newPlayer) throw new PlayerNotFoundException();

    if (!oldPlayer) {
      oldPlayer = await this.resetPlayer(newPlayer);
      isNew = true;
    }

    const merged = createHistoricalPlayer(oldPlayer, newPlayer);

    merged.sessionReset = oldPlayer.sessionReset;
    merged.isNew = isNew;

    return merged;
  }

  public async getStored(uuid: string): Promise<Player | null> {
    const session = await this.#sessionModel
      .findOne({ uuid: normalizeUuid(uuid) })
      .lean()
      .exec();

    return session && deserialize(Player, flatten(session));
  }

  public async getStoredStart(uuid: string): Promise<number | undefined> {
    const session = await this.#sessionModel
      .findOne({ uuid: normalizeUuid(uuid) })
      .select({ sessionReset: true })
      .lean()
      .exec();

    return getSessionStart(session?.sessionReset);
  }

  async delete(discordId: string) {
    const user = await this.#userModel
      .findOne()
      .where("id")
      .equals(discordId)
      .lean()
      .exec();

    if (!user || !user.uuid) throw new UnauthorizedException();

    await this.#sessionModel
      .deleteOne()
      .where("uuid")
      .equals(user.uuid)
      .lean()
      .exec();
  }
}
