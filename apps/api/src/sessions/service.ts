/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Player, createHistoricalPlayer, deserialize, serialize } from "@statsify/schemas";
import { flatten } from "@statsify/util";
import {
  PlayerSearchBy,
  SessionNotFoundError,
  PlayerNotFoundError,
  type PlayerInput,
  CacheLevel,
  HypixelUnavailableError,
  UserNotFoundError,
  UserNotVerifiedError,
} from "@statsify/contract";
import type { AppContext } from "../orpc.ts";
import { getPlayer } from "../players/service.ts";
import { err, ok, Result, ResultAsync, safeTry } from "neverthrow";

export function getSessionAndReset(
  ctx: AppContext,
  input: PlayerInput
): ResultAsync<Player, PlayerNotFoundError | HypixelUnavailableError> {
  return safeTry(async function* () {
    const player = yield* await getPlayer(ctx, input, CacheLevel.Live);
    await resetPlayer(ctx, player);
    return ok(player);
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
): ResultAsync<Player, PlayerNotFoundError | SessionNotFoundError | HypixelUnavailableError> {
  return safeTry(async function* () {
    const player = yield* await getPlayer(ctx, input, CacheLevel.CacheOnly, {
      uuid: true,
      displayName: true,
    });

    let oldPlayer: Player | null = await ctx.sessions.findOne({ uuid: player.uuid }).lean().exec();

    let isNew = false;

    if (!oldPlayer && userUuid !== player.uuid)
      return err(
        new SessionNotFoundError({
          data: {
            player: {
              uuid: player.uuid,
              displayName: player.displayName,
            },
          },
        })
      );

    const newPlayer = yield* await getPlayer(
      ctx,
      { kind: PlayerSearchBy.Id, id: player.uuid },
      CacheLevel.Live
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

    return ok(merged);
  });
}

export async function deleteSession(
  ctx: AppContext,
  discordId: string
): Promise<Result<void, UserNotFoundError | UserNotVerifiedError>> {
  const user = await ctx.users.findOne({ id: discordId }, { uuid: true }).lean().exec();
  if (!user) return err(new UserNotFoundError());
  if (!user.uuid) return err(new UserNotVerifiedError());

  await ctx.sessions.deleteOne({ uuid: user.uuid }).lean().exec();

  return ok();
}
