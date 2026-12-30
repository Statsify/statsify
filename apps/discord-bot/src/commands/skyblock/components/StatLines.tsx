/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { PLAYER_STATS, type Stats } from "@statsify/skyblock";
import { arrayGroup, prettify } from "@statsify/util";
import type { LocalizeFunction } from "@statsify/discord";

const MAX_STATS_PER_LINE = 3;

interface StatLinesProps {
  label: string;
  stats: Stats;
  t: LocalizeFunction;
}

export const StatLines = ({ label, stats, t }: StatLinesProps) => {
  const values = PLAYER_STATS.map(({ id, color }) => ({ id, color, value: stats[id] ?? 0 }))
    .filter(({ value }) => value !== 0)
    .map(({ id, color, value }) => `${color}${value < 0 ? "" : "+"}${t(value)} ${prettify(id)}`);

  if (values.length === 0) return <></>;

  const lineCount = Math.ceil(values.length / MAX_STATS_PER_LINE);
  const lines = arrayGroup(values, Math.ceil(values.length / lineCount));

  return (
    <box width="100%" direction="column">
      {lines.map((line, index) => (
        <text>{`${index === 0 ? `§7${label}: ` : ""}${line.join(" ")}`}</text>
      ))}
    </box>
  );
};
