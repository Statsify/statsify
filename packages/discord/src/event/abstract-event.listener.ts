/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { MappedEvents } from "@discordjs/core";

export abstract class AbstractEventListener<T extends keyof MappedEvents> {
  abstract event: T;

  abstract onEvent(data: MappedEvents[T][0]["data"]): void | Promise<void>;
}
