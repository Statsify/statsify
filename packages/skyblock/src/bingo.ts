/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { countTiersReached } from "#leveling";
import type { APIData } from "@statsify/util";

export interface BingoGoal {
  id: string;
  name: string;
  community?: { tier: number; tiers: number };
  completed: boolean;
}

export interface BingoView {
  name: string;
  end: number;
  goals: BingoGoal[];
  // A player who never played Bingo has null.
  player: { points: number; completed: number; events: number } | null;
}

export function toBingoView({ id, name, end, goals }: APIData, player: APIData | null): BingoView {
  const event = player?.events.find(({ key }: APIData) => key === id);
  const completed = new Set(event?.completed_goals);

  return {
    name,
    end,
    goals: goals.map(({ id, name, tiers, progress = 0 }: APIData) => ({
      id,
      name,
      community: tiers && {
        tier: countTiersReached(progress, tiers),
        tiers: tiers.length,
      },
      completed: completed.has(id),
    })),
    player: player && {
      points: event?.points ?? 0,
      completed: completed.size,
      events: player.events.length,
    },
  };
}
