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
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import { addWeeks, getUnixTime, parse, startOfTomorrow } from "date-fns";
import { redis } from "#redis";

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

export interface LeaderboardInput {
  field: string;
  page: number;
  position?: number;
}

const PAGE_SIZE = 10;

const logger = new Logger("LeaderboardService");

export async function addLeaderboards<T>(
  constructor: Constructor<T>,
  instance: Flatten<T>,
  idField: keyof T,
  { remove = false }: { remove?: boolean } = {}
) {
  const fields = getLeaderboardFields(constructor);
  const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

  const child = transaction?.startChild({
    op: "redis",
    description: `add ${constructor.name} leaderboards`,
  });

  const pipeline = redis.multi();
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

  await pipeline.execAsPipeline();

  child?.finish();
}

export async function getLeaderboard<T>(
  constructor: Constructor<T>,
  { field, page, position }: LeaderboardInput,
  getAdditionalStats: (
    ids: string[],
    fields: string[]
  ) => Promise<Map<string, LeaderboardAdditionalStats>>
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

  let top = page * PAGE_SIZE;
  let highlight: number | undefined = undefined;

  if (position !== undefined) {
    highlight = position - 1;
    top = highlight - (highlight % PAGE_SIZE);
  }

  const bottom = top + PAGE_SIZE;

  const leaderboard = await getLeaderboardRange(constructor, field, top, bottom - 1, sort);

  const additionalFieldMetadata = additionalFields.map((k) =>
    getLeaderboardField(constructor, k, false)
  );

  const extraDisplayMetadata = extraDisplay
    ? getLeaderboardField(constructor, extraDisplay, false)
    : undefined;

  const additionalStats = await getAdditionalStats(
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
    logger.warn(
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
    page: top / PAGE_SIZE,
  };
}

export async function getLeaderboardRankings<T>(
  constructor: Constructor<T>,
  fields: string[],
  id: string
) {
  const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

  const child = transaction?.startChild({
    op: "redis",
    description: `get ${constructor.name} rankings`,
  });

  const pipeline = redis.multi();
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

  const responses = await pipeline.execAsPipeline();

  child?.finish();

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

export async function getLeaderboardRange<T>(
  constructor: Constructor<T>,
  field: string,
  top: number,
  bottom: number,
  sort = "DESC"
) {
  const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

  const child = transaction?.startChild({
    op: "redis",
    description: `get ${constructor.name} leaderboards`,
  });

  const name = constructor.name.toLowerCase();
  field = `${name}.${field}`;

  const scores = await redis.zRangeWithScores(
    field,
    top,
    bottom,
    sort === "ASC" ? undefined : { REV: true }
  );

  child?.finish();

  return scores.map(({ value, score }, i) => ({ id: value, score, index: i + top }));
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
