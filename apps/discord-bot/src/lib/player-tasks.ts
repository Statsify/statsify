/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getLogo } from "@statsify/assets";
import type { ApiService, CommandContext } from "@statsify/discord";

export function playerTasks<T extends { uuid: string }>(
  apiService: ApiService,
  context: CommandContext,
  player: Promise<T>
) {
  const user = context.getUser();
  const selfUuid = context.option("player") ? undefined : user?.uuid;
  const getUuid = async () => selfUuid ?? (await player).uuid;

  return {
    player: () => player,
    logo: () => getLogo(user),
    skin: async () => apiService.getPlayerSkin(await getUuid(), user),
    badge: async () => apiService.getUserBadge(await getUuid()),
  };
}
