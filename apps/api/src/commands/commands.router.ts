/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const commandsRouter = authed.commands.router({
  usage: authed.commands.usage.handler(async ({ context }) => {
    const usage = await context.commandsService.getCommandUsage();

    return {
      success: true,
      usage,
    };
  }),

  run: authed.commands.run.handler(async ({ input: { query }, context }) => {
    await context.commandsService.incrementCommandRun(query.command);

    return { success: true };
  }),
});
