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
import { formatProfileName } from "@statsify/skyblock";
import { GridRows } from "./components/ItemGrid.js";
import { removeFormatting } from "@statsify/util";
import type { Image } from "skia-canvas";
import type { LocalizeFunction } from "@statsify/discord";
import type { PostSkyBlockRankingsResponse } from "@statsify/api-client";

const RANKS_SHOWN = 16;

const SKYBLOCK_PREFIX = new RegExp(`^${removeFormatting(FormattedGame.SKYBLOCK)} `);

interface SkyBlockRanksProfileProps {
  ranks: PostSkyBlockRankingsResponse;
  skin: Image;
  badge?: Image;
  background: Image;
  logo: Image;
  user: User | null;
  t: LocalizeFunction;
  title: string;
}

export const SkyBlockRanksProfile = ({
  ranks: { displayName, profiles, rankings },
  t,
  ...card
}: SkyBlockRanksProfileProps) => {
  const profileNames = new Map(
    profiles.map((profile) => [profile.profileId, formatProfileName(profile)])
  );

  const cells = rankings.slice(0, RANKS_SHOWN).map(({ name, rank, value, profileId }) => {
    const board = removeFormatting(name).replace(SKYBLOCK_PREFIX, "");
    const shown = typeof value === "number" ? t(value) : value;
    return (
      <Table.td
        title={`§f${board}`}
        value={`§e#${t(rank)} §7${shown} §7(${profileNames.get(profileId)}§7)`}
        color="§f"
        size="small"
      />
    );
  });

  return (
    <Card {...card} name={displayName}>
      {cells.length > 0 ? (
        <Table.table>
          <GridRows columns={2}>{cells}</GridRows>
        </Table.table>
      ) : (
        <Empty text={t("skyblock.noRanks")} />
      )}
    </Card>
  );
};
