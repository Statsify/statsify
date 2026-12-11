/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { getCommandUsage, incrementCommandRuns } from "./commands.service.ts";
import { authed } from "../orpc.ts";

export const commandsRouter = authed.commands.router({
  usage: authed.commands.usage.handler(async () => {
    const usage = await getCommandUsage();

    return {
      success: true,
      usage,
    };
  }),

  run: authed.commands.run.handler(async ({ input: { query } }) => {
    await incrementCommandRuns(query.command);

    return { success: true };
  }),
});
