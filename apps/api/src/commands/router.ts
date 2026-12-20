/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";
import { getCommandUsage, incrementCommandRuns } from "./service.ts";

export const commandsRouter = authed.commands.router({
  usage: authed.commands.usage.handler(({ context }) => getCommandUsage(context)),

  run: authed.commands.run.handler(async ({ input: { params }, context }) => {
    await incrementCommandRuns(context, params.command);
  }),
});
