/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  CacheLevel,
  PlayerNotFoundException,
  SessionNotFoundException,
} from "@statsify/api-client";
import { ORPCError } from "@orpc/server";
import { Player, User, createHistoricalPlayer, deserialize, serialize } from "@statsify/schemas";
import { PlayerService } from "#player";
import { flatten } from "@statsify/util";
import { getModelForClass } from "@typegoose/typegoose";

class Session extends Player {}

export class SessionService {
  readonly #playerService: PlayerService;
  readonly #sessionModel = getModelForClass(Session, { schemaOptions: { collection: "session" } });
  readonly #userModel = getModelForClass(User);

  constructor(playerService: PlayerService) {
    this.#playerService = playerService;
  }

  async getAndReset(tag: string) {
    const { player, hypixelError } = await this.#playerService.getWithFallback(
      tag,
      CacheLevel.LIVE
    );

    if (hypixelError) throw hypixelError;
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
  ): Promise<{ player: Player; hypixelUnavailable: boolean }> {
    const player = await this.#playerService.get(tag, CacheLevel.CACHE_ONLY, {
      uuid: true,
      displayName: true,
    });

    if (!player) throw new PlayerNotFoundException();

    let oldPlayer = (await this.#sessionModel
      .findOne({ uuid: player.uuid })
      .lean()
      .exec()) as Player;

    let isNew = false;

    if (!oldPlayer && userUuid !== player.uuid)
      throw new SessionNotFoundException(player.uuid, player.displayName);

    const { player: newPlayer, hypixelError } = await this.#playerService.getWithFallback(
      player.uuid,
      CacheLevel.LIVE
    );

    if (!newPlayer) throw new PlayerNotFoundException();

    if (oldPlayer) {
      oldPlayer = deserialize(Player, flatten(oldPlayer));
    } else {
      if (hypixelError) throw hypixelError;
      oldPlayer = await this.resetPlayer(newPlayer);
      isNew = true;
    }

    const merged = createHistoricalPlayer(oldPlayer, newPlayer);

    merged.sessionReset = oldPlayer.sessionReset;
    merged.isNew = isNew;

    return { player: merged, hypixelUnavailable: Boolean(hypixelError) };
  }

  async delete(discordId: string) {
    const user = await this.#userModel.findOne().where("id").equals(discordId).lean().exec();

    if (!user || !user.uuid) throw new ORPCError("UNAUTHORIZED");

    await this.#sessionModel.deleteOne().where("uuid").equals(user.uuid).lean().exec();
  }
}
