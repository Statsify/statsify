/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export class Key {
  name: string;
  lifetimeRequests: number;
  recentRequests: number;
  resetTime: number;
  limit: number;
}
