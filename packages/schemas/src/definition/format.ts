/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { formatRaceTime, formatTime } from "@statsify/util";

export interface Format {
  format(value: number): string | number;
}

const time: Format = { format: formatTime };
const raceTime: Format = { format: formatRaceTime };

export const formats = { time, raceTime };
