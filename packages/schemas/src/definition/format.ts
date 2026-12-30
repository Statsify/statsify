/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { formatRaceTime, formatTime, getTimePrecision, parseTime } from "@statsify/util";

export interface Format {
  format(value: number): string | number;
  parse(input: string): number;
  precision?(value: number): number;
}

const time: Format = { format: formatTime, parse: parseTime, precision: getTimePrecision };
const raceTime: Format = { format: formatRaceTime, parse: parseTime };

export const formats = { time, raceTime };
