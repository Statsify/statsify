/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  format,
  formatDistanceToNowStrict,
  previousSunday,
  startOfMonth,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import { ElementNode } from "@statsify/rendering";
import { HistoricalTimes, HistoricalType } from "@statsify/api-client";
import { prettify } from "@statsify/util";

interface HistoricalHeaderProps {
  skin: JSX.Element;
  nameTag: JSX.Element;
  time: HistoricalTimeData;
  startTime?: Date;
  endTime?: Date;
  title: string;
  sidebar?: ElementNode;
}

export interface HistoricalTimeData {
  timeType: HistoricalType;
  startTime?: Date;
  endTime?: Date;
  sessionReset?: Date;
}

const DATE_FORMAT = "MM/dd/yyyy";

export const HistoricalHeader = ({
  skin,
  nameTag,
  title,
  sidebar,
  time: { timeType, startTime, endTime, sessionReset },
}: HistoricalHeaderProps) => {
  const now = new Date();
  let start = now;
  let end = now;

  switch (timeType) {
    case HistoricalTimes.DAILY:
      start = subDays(now, 1);
      end = now;
      break;
    case HistoricalTimes.WEEKLY:
      start = previousSunday(now);
      end = now;
      break;
    case HistoricalTimes.MONTHLY:
      start = startOfMonth(now);
      end = now;
      break;
    case HistoricalTimes.LAST_DAY:
      start = subDays(now, 2);
      end = subDays(now, 1);
      break;
    case HistoricalTimes.LAST_WEEK:
      end = previousSunday(now);
      start = subWeeks(end, 1);
      break;
    case HistoricalTimes.LAST_MONTH:
      end = startOfMonth(now);
      start = subMonths(end, 1);
      break;
    case HistoricalTimes.SESSION:
      break;
  }

  if (startTime) start = startTime;
  if (endTime) end = endTime;

  return (
    <div width="100%">
      {skin}
      <div width="remaining" height="remaining" direction="column">
        {nameTag}
        <box width="100%" height="remaining">
          <text>
            {timeType === HistoricalTimes.SESSION ?
              `Started ${format(sessionReset!, DATE_FORMAT)} (${formatDistanceToNowStrict(
                sessionReset!,
                { addSuffix: true, roundingMethod: "floor" }
              )})` :
              `${format(start, DATE_FORMAT)} ➡ ${format(end, DATE_FORMAT)}`}
          </text>
        </box>
        <div width="100%">
          <box padding={{ left: 12, right: 12 }}>
            <text>§l{prettify(timeType.toLowerCase())}</text>
          </box>
          <box width="remaining">
            <text>{title}</text>
          </box>
        </div>
      </div>
      {sidebar ?? <></>}
    </div>
  );
};
