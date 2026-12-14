/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { createRedisConnection } from "#redis";
import { GuildSchema, PlayerSchema, getFields } from "@statsify/schemas";
import { config } from "@statsify/config";
import { rootLogger } from "../logger.ts";

const logger = rootLogger.child({ context: "Redis Limiter" });
const redis = await createRedisConnection(await config("database.redisUrl"));

const limit = async () => {
  for (const schema of [PlayerSchema, GuildSchema]) {
    const oldLeaderboardPipeline = redis.multi();
    const limitLeaderboardPipeline = redis.multi();

    const name = schema.name.toLowerCase();
    const fields = getFields(schema);

    for (const { path, leaderboard } of fields) {
      if (!leaderboard.enabled) oldLeaderboardPipeline.unlink(`${name}.${path}`);
    }

    // oxlint-disable-next-line no-await-in-loop
    await oldLeaderboardPipeline.execAsPipeline();

    const leaderboards = fields.filter(({ leaderboard }) => leaderboard.enabled);

    let memberCount = 0;

    for (const { path: field, leaderboard } of leaderboards) {
      if (!leaderboard.enabled) continue;

      const path = `${name}.${field}`;
      const { sort, limit } = leaderboard;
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

    logger.info(`Limited ${leaderboards.length} ${name} leaderboards`);
    logger.info(
      `There are ${memberCount.toLocaleString()} possible members in the ${name} leaderboards`
    );
  }
};

await limit();
await redis.close();
