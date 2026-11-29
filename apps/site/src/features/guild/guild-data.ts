/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PAGE_STALE_MS } from "~/lib/player-route";
import { orpc } from "~/lib/orpc";

const GUILD_GEXP_PERIODS = [
  { raw: "daily", scaled: "scaledDaily", label: "stats.guild.daily" },
  { raw: "weekly", scaled: "scaledWeekly", label: "stats.guild.weekly" },
  { raw: "monthly", scaled: "scaledMonthly", label: "stats.guild.monthly" },
] as const;

export const GUILD_GEXP_SECTIONS = [
  {
    id: "guild-exp",
    title: "guild.exp",
    periods: GUILD_GEXP_PERIODS.map(({ raw, label }) => ({ key: raw, label })),
  },
  {
    id: "guild-scaled-exp",
    title: "default:stats.guild.scaledGexp",
    periods: GUILD_GEXP_PERIODS.map(({ scaled, label }) => ({
      key: scaled,
      label,
    })),
  },
] as const;

export const guildPageQuery = (name: string) =>
  orpc.guild.page.queryOptions({ input: { name }, staleTime: PAGE_STALE_MS });
