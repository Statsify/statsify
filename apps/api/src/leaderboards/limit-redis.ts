/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { type RedisClient, createRedisConnection } from "#redis";
import { Guild, scanMetadata, Player } from "@statsify/schemas";
import { config } from "@statsify/config";
import { incrementRequestAttributes, withRequestEvent } from "@statsify/logger";

const limit = async (redis: RedisClient) => {
  for (const constructor of [Player, Guild]) {
    const oldLeaderboardPipeline = redis.multi();
    const limitLeaderboardPipeline = redis.multi();

    const name = constructor.name.toLowerCase();
    const fields = scanMetadata(constructor);

    for (const [key, value] of fields) {
      if (!value.leaderboard.enabled) oldLeaderboardPipeline.unlink(`${name}.${key}`);
    }

    // oxlint-disable-next-line no-await-in-loop
    await oldLeaderboardPipeline.execAsPipeline();

    const leaderboards = fields.filter(([, value]) => value.leaderboard.enabled);

    let memberCount = 0;

    for (const [key, value] of leaderboards) {
      if (!value.leaderboard.enabled) continue;

      const path = `${name}.${key}`;
      const { sort, limit } = value.leaderboard;
      if (limit === Number.POSITIVE_INFINITY) continue;

      memberCount += limit;

      // Rank ranges are inclusive, so both keep exactly `limit` members
      if (sort === "DESC") {
        limitLeaderboardPipeline.zRemRangeByRank(path, 0, -(limit + 1));
      } else {
        limitLeaderboardPipeline.zRemRangeByRank(path, limit, -1);
      }
    }

    // oxlint-disable-next-line no-await-in-loop
    await limitLeaderboardPipeline.execAsPipeline();

    incrementRequestAttributes({
      "statsify.leaderboard.count": leaderboards.length,
      "statsify.leaderboard.member_limit": memberCount,
    });
  }
};

const outcome = await withRequestEvent(
  () =>
    Sentry.startSpan({ op: "cron", name: "limit-redis" }, async () => {
      const redis = await createRedisConnection(await config("database.redisUrl"));

      try {
        await limit(redis);
      } finally {
        await redis.close();
      }
    }),
  () => "cron limit-redis"
);

if (outcome === "error") process.exitCode = 1;
