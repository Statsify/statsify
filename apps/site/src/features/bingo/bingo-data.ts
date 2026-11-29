/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ensurePlayer } from "~/features/player/resolve";
import { rpc } from "~/lib/orpc";
import type { BingoPlayer } from "@statsify/contract";
import type { QueryClient } from "@tanstack/react-query";

export async function loadBingoPlayer(
  queryClient: QueryClient,
  name: string,
): Promise<BingoPlayer | null> {
  const identity = await ensurePlayer(queryClient, name);
  return identity && (await rpc.player.bingo({ uuid: identity.uuid }));
}
