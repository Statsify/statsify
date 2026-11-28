/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { getLevel } from "../player/gamemodes/bedwars/util.js";
import { getNetworkExp } from "../player/gamemodes/general/util.js";
import type { Player } from "../player/index.js";

// Discord's ApplicationRoleConnectionMetadataType.IntegerGreaterThanOrEqual
const INTEGER_GREATER_THAN_OR_EQUAL = 2;

// Ordered so Discord's "at least" check reads as "this rank or higher"
const RANK_TIERS = [
  ["None", ["DEFAULT"]],
  ["VIP", ["VIP"]],
  ["VIP+", ["VIP+"]],
  ["MVP", ["MVP"]],
  ["MVP+", ["MVP+"]],
  ["MVP++", ["MVP++", "bMVP++"]],
  ["YouTube", ["YOUTUBE"]],
  ["Staff", ["HELPER", "MOD", "GM", "ADMIN", "OWNER", "STAFF"]],
] as const;

const RANK_TO_TIER = new Map<string, number>(
  RANK_TIERS.flatMap(([, ranks], tier) =>
    ranks.map((rank) => [rank, tier] as const),
  ),
);

// Discord allows 5 records per app, shared by every server
export const ROLE_CONNECTION_METADATA = [
  {
    key: "network_level",
    name: "Network Level",
    description: "Hypixel network level",
    type: INTEGER_GREATER_THAN_OR_EQUAL,
    value: ({ stats: { general } }: Player) => {
      // networkLevel is rounded to 2 decimals, so 249.996 is stored as 250
      const level = Math.floor(general.networkLevel);
      return getNetworkExp(level) > general.networkExp ? level - 1 : level;
    },
  },
  {
    key: "bedwars_stars",
    name: "BedWars Stars",
    description: "BedWars stars on Hypixel",
    type: INTEGER_GREATER_THAN_OR_EQUAL,
    // From exp, since a deserialized level is rounded to 2 decimals
    value: (player: Player) => Math.floor(getLevel(player.stats.bedwars.exp)),
  },
  {
    key: "hypixel_rank",
    name: "Hypixel Rank",
    description: `Rank by number: ${RANK_TIERS.map(([name], tier) => `${tier} ${name}`).join(", ")}`,
    type: INTEGER_GREATER_THAN_OR_EQUAL,
    // Other ranks are one-off prefixes like PIG+++, which get no tier
    value: (player: Player) => RANK_TO_TIER.get(player.rank),
  },
] as const;

export const getRoleConnectionMetadata = (player: Player) => {
  const metadata: Record<string, string> = {};

  for (const { key, value } of ROLE_CONNECTION_METADATA) {
    const result = value(player);
    if (result !== undefined) metadata[key] = `${result}`;
  }

  return metadata;
};

export class RoleConnection {
  @Field({ mongo: { index: true, unique: true } })
  public id: string;

  @Field({ mongo: { index: true } })
  public uuid: string;

  @Field()
  public accessToken: string;

  @Field()
  public refreshToken: string;

  @Field()
  public expiresAt: number;

  @Field()
  public pushedAt: number;

  @Field()
  public pushedBody: string;
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const stats = {
    general: { networkLevel: 1, networkExp: 0 },
    bedwars: { exp: 0 },
  };

  suite("getRoleConnectionMetadata", () => {
    it("should floor a network level that rounds up to 250", () => {
      const player = {
        rank: "MVP",
        stats: {
          general: { networkLevel: 250, networkExp: 79_676_975 },
          bedwars: { exp: 0 },
        },
      } as Player;

      expect(getRoleConnectionMetadata(player).network_level).toBe("249");
    });

    it("should keep a network level of exactly 250", () => {
      const player = {
        rank: "MVP",
        stats: {
          general: { networkLevel: 250, networkExp: 79_680_000 },
          bedwars: { exp: 0 },
        },
      } as Player;

      expect(getRoleConnectionMetadata(player).network_level).toBe("250");
    });

    it("should give bMVP++ the MVP++ tier", () => {
      const player = { rank: "bMVP++", stats } as Player;
      expect(getRoleConnectionMetadata(player).hypixel_rank).toBe("5");
    });

    it("should leave out a one-off prefix", () => {
      const player = { rank: "PIG+++", stats } as Player;
      expect(getRoleConnectionMetadata(player)).not.toHaveProperty(
        "hypixel_rank",
      );
    });
  });
}
