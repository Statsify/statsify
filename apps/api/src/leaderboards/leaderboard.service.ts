/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import type { Constructor, Flatten } from "@statsify/util";
import {
  HYPIXEL_TIME_ZONE,
  type LeaderboardEnabledMetadata,
  getLeaderboardField,
  getLeaderboardFields,
} from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import { addWeeks, getUnixTime, parse, startOfTomorrow } from "date-fns";
import type { AppContext } from "../orpc.ts";

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

export async function addLeaderboards<T>(
  ctx: AppContext,
  constructor: Constructor<T>,
  instance: Flatten<T>,
  idField: keyof T,
  remove = false
) {
  const fields = getLeaderboardFields(constructor);
  const pipeline = ctx.redis.multi();
  const name = constructor.name.toLowerCase();

  const id = instance[idField] as unknown as string;

  for (const [field, metadata] of fields) {
    const value = instance[field] as unknown as number;
    const key = `${name}.${String(field)}`;

    if (remove || value === 0 || Number.isNaN(value) || typeof value !== "number") {
      pipeline.zRem(key, id);
      continue;
    }

    pipeline.zAdd(key, { score: value, value: id });

    if (metadata.leaderboard.enabled && metadata.leaderboard.resetEvery) {
      const time = getLeaderboardExpiryTime(metadata.leaderboard);
      pipeline.expireAt(key, time);
    }
  }

  await Sentry.startSpan({ op: "redis", name: `add ${constructor.name} leaderboards` }, () =>
    pipeline.execAsPipeline()
  );
}

// const PAGE_SIZE = 10;

// let top: number;
// let bottom: number;
// let highlight: number | undefined = undefined;

// switch (type) {
//   case LeaderboardQuery.PAGE:
//     top = (input as number) * PAGE_SIZE;
//     bottom = top + PAGE_SIZE;
//     break;

//   case LeaderboardQuery.INPUT: {
//     const ranking = await this.searchLeaderboardInput(input as string, field);
//     highlight = ranking - 1;
//     top = highlight - (highlight % 10);
//     bottom = top + PAGE_SIZE;
//     break;
//   }
//   case LeaderboardQuery.POSITION: {
//     const position = (input as number) - 1;
//     highlight = position;
//     top = position - (position % 10);
//     bottom = top + PAGE_SIZE;
//     break;
//   }
// }

type Range = { start: number; end: number };

export async function getLeaderboardRange<T>(
  ctx: AppContext,
  constructor: Constructor<T>,
  field: string,
  range: Range
) {
  const {
    fieldName,
    additionalFields = [],
    extraDisplay,
    formatter,
    sort,
    name,
    hidden,
  } = getLeaderboardField(constructor, field) as LeaderboardEnabledMetadata;

  const leaderboard = await getLeaderboardFromRedis(ctx, constructor, field, range, sort);

  const additionalFieldMetadata = additionalFields.map((k) =>
    getLeaderboardField(constructor, k, false)
  );

  const extraDisplayMetadata = extraDisplay
    ? getLeaderboardField(constructor, extraDisplay, false)
    : undefined;

  const additionalStats = await this.getAdditionalStats(
    leaderboard.map(({ id }) => id),
    [...additionalFields.filter((k) => k !== field), ...(extraDisplay ? [extraDisplay] : [])]
  );

  const data = [];

  for (const doc of leaderboard) {
    const stats = additionalStats.get(doc.id);
    if (!stats) continue;

    if (extraDisplay) {
      const extraDisplayValue = stats[extraDisplay] ?? extraDisplayMetadata?.default;
      // Only add the extra display if it exists
      stats.name = extraDisplayValue ? `${extraDisplayValue}§r ${stats.name}` : stats.name;
    }

    const field = formatter ? formatter(doc.score) : doc.score;

    const additionalValues = additionalFields.map((key, index) => {
      const value = stats[key] ?? additionalFieldMetadata[index].default;

      if (additionalFieldMetadata[index].formatter)
        return additionalFieldMetadata[index].formatter?.(value);

      return value;
    });

    const fields = [];

    if (!hidden) fields.push(field);
    fields.push(...additionalValues);

    data.push({
      id: doc.id,
      fields,
      name: stats.name,
      position: doc.index + 1,
      highlight: doc.index === highlight,
    });
  }

  const missing = leaderboard.length - data.length;

  if (missing > 0) {
    this.#logger.warn(
      `${missing} of ${leaderboard.length} rows on ${constructor.name} ${field} page ${top / PAGE_SIZE} have no document`
    );
  }

  const fields = [];
  if (!hidden) fields.push(fieldName);
  fields.push(...additionalFieldMetadata.map(({ fieldName }) => fieldName));

  return {
    name,
    fields,
    data,
    // page: top / PAGE_SIZE,
  };
}

export async function getLeaderboardRankings<T>(
  ctx: AppContext,
  constructor: Constructor<T>,
  fields: string[],
  id: string
) {
  const pipeline = ctx.redis.multi();
  const constructorName = constructor.name.toLowerCase();

  const leaderboardFields: LeaderboardEnabledMetadata[] = [];

  for (const field of fields) {
    const metadata = getLeaderboardField(constructor, field);
    leaderboardFields.push(metadata);

    const key = `${constructorName}.${field}`;

    pipeline.zScore(key, id);

    if (metadata.sort === "ASC") {
      pipeline.zRank(key, id);
    } else {
      pipeline.zRevRank(key, id);
    }
  }

  const responses = await Sentry.startSpan(
    { op: "redis", name: `get ${constructor.name} rankings` },
    () => pipeline.execAsPipeline()
  );

  if (!responses) throw new ORPCError("INTERNAL_SERVER_ERROR");

  const rankings = [];

  for (let i = 0; i < responses.length; i += 2) {
    const value = responses[i];
    const rank = responses[i + 1];

    if (rank === undefined || rank === null || value === undefined || value === null) continue;

    const index = i / 2;
    const metadata = leaderboardFields[index];

    if (Number(rank) >= metadata.limit) continue;

    const numberValue = Number(value);

    const formattedValue = metadata.formatter ? metadata.formatter(numberValue) : numberValue;

    rankings.push({
      field: fields[index],
      rank: Number(rank) + 1,
      value: formattedValue,
      name: metadata.name,
    });
  }

  return rankings;
}

async function getLeaderboardFromRedis<T>(
  ctx: AppContext,
  constructor: Constructor<T>,
  field: string,
  range: Range,
  sort = "DESC"
) {
  const name = constructor.name.toLowerCase();

  const scores = await ctx.redis.zRangeWithScores(
    `${name}.${field}`,
    range.start,
    range.end - 1,
    sort === "ASC" ? undefined : { REV: true }
  );

  return scores.map(({ value, score }, i) => ({ id: value, score, index: i + range.start }));
}

function getLeaderboardExpiryTime(leaderboard: LeaderboardEnabledMetadata): number {
  if (!leaderboard.resetEvery)
    throw new Error("To get a leaderboard expiry time, `resetEvery` must be specified");

  if (leaderboard.resetEvery === "day")
    return getUnixTime(startOfTomorrow({ in: HYPIXEL_TIME_ZONE }));

  const now = new Date();
  const reset = parse(leaderboard.resetEvery, "EEEE", now, { in: HYPIXEL_TIME_ZONE });

  return getUnixTime(reset > now ? reset : addWeeks(reset, 1));
}

export abstract class LeaderboardService {
  readonly #logger = new Logger("LeaderboardService");

  protected abstract searchLeaderboardInput(input: string, field: string): Promise<number>;

  protected abstract getAdditionalStats(
    ids: string[],
    fields: string[]
  ): Promise<Map<string, LeaderboardAdditionalStats>>;
}
