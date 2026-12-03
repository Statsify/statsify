/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Redis } from "ioredis";
import { Guild, scanMetadata, Player } from "@statsify/schemas";
import { Logger } from "@statsify/logger";
import { config } from "@statsify/util";

const logger = new Logger("Redis Limiter");
const redis = new Redis(await config("database.redisUrl"));

const limit = async () => {
  for (const constructor of [Player, Guild]) {
    const oldLeaderboardPipeline = redis.pipeline();
    const limitLeaderboardPipeline = redis.pipeline();

    const name = constructor.name.toLowerCase();
    const fields = scanMetadata(constructor);

    for (const [key, value] of fields) {
      if (!value.leaderboard.enabled)
        oldLeaderboardPipeline.unlink(`${name}.${key}`);
    }

    // oxlint-disable-next-line no-await-in-loop
    await oldLeaderboardPipeline.exec();

    const leaderboards = fields.filter(
      ([, value]) => value.leaderboard.enabled,
    );

    let memberCount = 0;

    for (const [key, value] of leaderboards) {
      if (!value.leaderboard.enabled) continue;

      const path = `${name}.${key}`;
      const { sort, limit } = value.leaderboard;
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
