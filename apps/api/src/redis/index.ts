/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Logger } from "@statsify/logger";
import { config } from "@statsify/config";
import { createClient } from "redis";

const logger = new Logger("Redis");

export const redis = createClient({ url: await config("database.redisUrl") });

// Without a listener, node-redis throws on a dropped connection and crashes the process
redis.on("error", (error) => logger.error(error));
