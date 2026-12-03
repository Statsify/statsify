/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Redis } from "ioredis";
import { GuildSchema, PlayerSchema, getFields } from "@statsify/schemas";
import { Logger } from "@statsify/logger";

const logger = new Logger("Redis Limiter");
const redis = new Redis(process.env.REDIS_URL!);

const limit = async () => {
  for (const schema of [PlayerSchema, GuildSchema]) {
    const oldLeaderboardPipeline = redis.pipeline();
    const limitLeaderboardPipeline = redis.pipeline();

    const name = schema.name.toLowerCase();
    const fields = getFields(schema);

    for (const { path, leaderboard } of fields) {
      if (!leaderboard.enabled)
        oldLeaderboardPipeline.unlink(`${name}.${path}`);
    }

    // oxlint-disable-next-line no-await-in-loop
    await oldLeaderboardPipeline.exec();

    const leaderboards = fields.filter(
      ({ leaderboard }) => leaderboard.enabled,
    );

    let memberCount = 0;

    for (const { path: field, leaderboard } of leaderboards) {
      if (!leaderboard.enabled) continue;

      const path = `${name}.${field}`;
      const { sort, limit } = leaderboard;
      if (limit === Number.POSITIVE_INFINITY) continue;

      memberCount += limit;

      // Rank ranges are inclusive, so both keep exactly `limit` members
      if (sort === "DESC") {
        limitLeaderboardPipeline.zremrangebyrank(path, 0, -(limit + 1));
      } else {
        limitLeaderboardPipeline.zremrangebyrank(path, limit, -1);
      }
    }

    // oxlint-disable-next-line no-await-in-loop
    await limitLeaderboardPipeline.exec();

    logger.log(`Limited ${leaderboards.length} ${name} leaderboards`);
    logger.log(
      `There are ${memberCount.toLocaleString()} possible members in the ${name} leaderboards`,
    );
  }
};

const runLimits = () => limit().catch((error) => logger.error(error));

runLimits();
setInterval(runLimits, 10 * 60 * 1000);
