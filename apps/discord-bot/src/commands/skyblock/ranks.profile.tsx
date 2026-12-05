/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { FormattedGame, type User } from "@statsify/schemas";
import { Table } from "#components";
import { formatProfileName } from "@statsify/skyblock/display";
import { getGridRows } from "./components/ItemGrid.js";
import { removeFormatting } from "@statsify/util";
import type { Image } from "skia-canvas";
import type { LocalizeFunction } from "@statsify/discord";
import type { PostSkyBlockRankingsResponse } from "@statsify/api-client";
import type { ProfileSummary } from "@statsify/skyblock";

const RANKS = 16;

const SKYBLOCK_PREFIX = new RegExp(`^${removeFormatting(FormattedGame.SKYBLOCK)} `);

interface SkyBlockRanksProfileProps {
  rankings: PostSkyBlockRankingsResponse[];
  profiles: ProfileSummary[];
  displayName: string;
  skin: Image;
  badge?: Image;
  background: Image;
  logo: Image;
  user: User | null;
  t: LocalizeFunction;
  title: string;
}

export const SkyBlockRanksProfile = ({
  rankings,
  profiles,
  displayName,
  t,
  ...card
}: SkyBlockRanksProfileProps) => {
  const profileNames = new Map(profiles.map((profile) => [profile.id, formatProfileName(profile)]));

  const cells: JSX.Element[] = [];
  for (const { name, rank, value, id } of rankings) {
    // A row lingers on a profile the player left until the boards drop it.
    const profileName = profileNames.get(id.split(":")[1]);
    if (!profileName) continue;

    const board = removeFormatting(name).replace(SKYBLOCK_PREFIX, "");
    const shown = typeof value === "number" ? t(value) : value;
    cells.push(
      <Table.td
        title={`§f${board}`}
        value={`§e#${t(rank)} §7${shown} §7(${profileName}§7)`}
        color="§f"
        size="small"
      />
    );
    if (cells.length === RANKS) break;
  }

  return (
    <Card {...card} name={displayName}>
      {cells.length > 0 ? (
        <Table.table>{getGridRows(cells, 2)}</Table.table>
      ) : (
        <Empty text={t("skyblock.noRanks")} />
      )}
    </Card>
  );
};
