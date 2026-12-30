/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { type SidebarItem, Table } from "#components";
import { LevelBar } from "./components/LevelBar.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockLevelProfile = ({ profile, t, ...card }: SkyBlockProfileProps) => {
  const level = profile.member.level!;
  const sidebar: SidebarItem[] = [[t("skyblock.xp"), t(level.xp), "§3"]];

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          <LevelBar title={t("skyblock.level")} level={level} color={profile.levelColor} t={t} />
        </Table.tr>
      </Table.table>
    </Card>
  );
};
