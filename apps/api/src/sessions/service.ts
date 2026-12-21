/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { CacheLevel } from "@statsify/api-client";
import { ORPCError } from "@orpc/server";
import { Player, createHistoricalPlayer, deserialize, serialize } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import {
  PlayerSearchBy,
  SessionNotFoundError,
  PlayerNotFoundError,
  type PlayerInput,
} from "@statsify/contract";
import type { AppContext } from "../orpc.ts";
import { getPlayer } from "../players/service.ts";
import { Result, AsyncResult } from "typescript-result";

export function getSessionAndReset(ctx: AppContext, input: PlayerInput) {
  return Result.gen(async function* () {
    const player = yield* await getPlayer(ctx, input, CacheLevel.LIVE);
    return resetPlayer(ctx, player);
  });
}

async function resetPlayer(ctx: AppContext, player: Player): Promise<Player> {
  const flatPlayer = flatten(player);
  flatPlayer.sessionReset = Math.round(Date.now() / 1000);

  const doc = serialize(Player, flatPlayer);

  await ctx.sessions.replaceOne({ uuid: doc.uuid }, doc, { upsert: true }).lean().exec();

  return deserialize(Player, flatPlayer);
}

export function getSession(
  ctx: AppContext,
  input: PlayerInput,
  userUuid?: string
): AsyncResult<Player, PlayerNotFoundError | SessionNotFoundError> {
  return Result.gen(async function* () {
    const player = yield* await getPlayer(ctx, input, CacheLevel.CACHE_ONLY, {
      uuid: true,
      displayName: true,
    });

    let oldPlayer = (await ctx.sessions.findOne({ uuid: player.uuid }).lean().exec()) as
      | Player
      | undefined;

    let isNew = false;

    if (!oldPlayer && userUuid !== player.uuid)
      return Result.error(
        new SessionNotFoundError({
          data: {
            uuid: player.uuid,
            displayName: player.displayName,
          },
        })
      );

    const newPlayer = yield* await getPlayer(
      ctx,
      { kind: PlayerSearchBy.Id, id: player.uuid },
      CacheLevel.LIVE
    );

    if (oldPlayer) {
      oldPlayer = deserialize(Player, flatten(oldPlayer));
    } else {
      oldPlayer = await resetPlayer(ctx, newPlayer);
      isNew = true;
    }

    const merged = createHistoricalPlayer(oldPlayer, newPlayer);

    merged.sessionReset = oldPlayer.sessionReset;
    merged.isNew = isNew;

    return merged;
  });
}

export async function deleteSession(ctx: AppContext, discordId: string) {
  const user = await ctx.users.findOne({ id: discordId }, { uuid: true }).lean().exec();
  if (!user || !user.uuid) throw new ORPCError("UNAUTHORIZED");
  await ctx.sessions.deleteOne({ uuid: user.uuid }).lean().exec();
}
