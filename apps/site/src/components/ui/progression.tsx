/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "./box";
import { MinecraftText } from "./minecraft-text";
import { useNumberFormat } from "~/i18n/use-number-format";
import type { Progression as ProgressionSchema } from "@statsify/schemas";

export const minigameXpBar = (percentage: number) => {
  const max = 10;
  // The caller can pass progress beyond the last level.
  const count = Math.min(max, Math.max(0, Math.ceil(max * percentage) || 0));
  return `§8[§b${"■".repeat(count)}§7${"■".repeat(max - count)}§8]`;
};

export const guildXpBar = (color: string, percentage: number) => {
  const max = 40;
  const count = Math.ceil(max * percentage);
  return `§8[${color}${"|".repeat(count)}§7${"|".repeat(max - count)}§8]`;
};

export function Progression({
  label,
  metric = "",
  progressLabel,
  progression,
  currentLevel,
  naturalLevel = currentLevel,
  nextLevel,
  decorativeBar = false,
  plain = false,
  className = "",
  xpBar = minigameXpBar,
}: {
  label: string;
  metric?: string;
  progressLabel?: string;
  progression: ProgressionSchema;
  currentLevel: string;
  naturalLevel?: string;
  nextLevel: string;
  decorativeBar?: boolean;
  plain?: boolean;
  xpBar?: (percentage: number) => string;
  className?: string;
}) {
  const n = useNumberFormat();

  // The previews don't wrap, but these lines have to on a narrow phone.
  return (
    <Box
      className={
        plain
          ? className
          : `text-mc-gray content:whitespace-normal ${className}`
      }
    >
      <p>
        {label}: <MinecraftText>{currentLevel}</MinecraftText>
      </p>
      <p>
        {progressLabel === undefined ? (
          <>{metric} Progress: </>
        ) : (
          <>{progressLabel}: </>
        )}
        <span className="text-mc-aqua">{n(progression.current)}</span>/
        <span className="text-mc-green">{n(progression.max ?? 0)}</span>
      </p>
      <p aria-hidden={decorativeBar || undefined}>
        <MinecraftText>
          {naturalLevel} {xpBar(progression.percent)} {nextLevel}
        </MinecraftText>
      </p>
    </Box>
  );
}
