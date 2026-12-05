/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { os } from "../orpc.js";

export const commandsRouter = os.commands.router({
  usage: os.commands.usage.handler(async ({ context }) => {
    const usage = await context.commandsService.getCommandUsage();

    return {
      success: true,
      usage,
    };
  }),

  run: os.commands.run.handler(async ({ input: { query }, context }) => {
    await context.commandsService.incrementCommandRun(query.command);

    return { success: true };
  }),
});
