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
import type { AppContext } from "../orpc.ts";
import { err, ok, safeTry, type Result } from "neverthrow";
import {
  LeaderboardFilterBy,
  LeaderboardItemUnranked,
  type Leaderboard,
  type LeaderboardFilter,
} from "@statsify/contract";

const logger = new Logger("LeaderboardLogger");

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

export type LeaderboardRange = { start: number; end: number };
export type LeaderboardWindow = { range: LeaderboardRange; highlight?: number };

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

export type AdditionalStatsResolver = (
  ctx: AppContext,
  ids: string[],
  fields: string[]
) => Promise<Map<string, LeaderboardAdditionalStats>>;

export type ItemInputIdResolver<ItemInput, E> = (
  ctx: AppContext,
  itemInput: ItemInput
) => Promise<Result<string, E>>;

const LEADERBOARD_PAGE_SIZE = 10;

async function filterToLeaderboardWindow<T, ItemInput, E>(
  ctx: AppContext,
  constructor: Constructor<T>,
  field: string,
  filter: LeaderboardFilter<ItemInput>,
  itemInputIdResolver: ItemInputIdResolver<ItemInput, E>
): Promise<Result<LeaderboardWindow, E | LeaderboardItemUnranked>> {
  if (filter === undefined) {
    return ok({ range: { start: 0, end: LEADERBOARD_PAGE_SIZE } });
  }

  switch (filter.kind) {
    case LeaderboardFilterBy.Page: {
      return ok({
        range: {
          start: filter.page * LEADERBOARD_PAGE_SIZE,
          end: (filter.page + 1) * LEADERBOARD_PAGE_SIZE,
        },
      });
    }

    case LeaderboardFilterBy.Position: {
      const highlight = filter.position - 1;
      const start = highlight - (highlight % LEADERBOARD_PAGE_SIZE);
      const end = start + LEADERBOARD_PAGE_SIZE;

      return ok({ range: { start, end }, highlight });
    }

    case LeaderboardFilterBy.Item: {
      return safeTry(async function* () {
        const id = yield* await itemInputIdResolver(ctx, filter.input);

        const rankings = await getLeaderboardRankings(ctx, { constructor, fields: [field], id });
        if (!rankings?.[0]) return err(new LeaderboardItemUnranked());

        const highlight = rankings[0].rank - 1;
        const start = highlight - (highlight % LEADERBOARD_PAGE_SIZE);
        const end = start + LEADERBOARD_PAGE_SIZE;

        return ok({ range: { start, end }, highlight });
      });
    }
  }
}

export type GetLeaderboardOptions<T, Item, E> = {
  constructor: Constructor<T>;
  field: string;
  filter: LeaderboardFilter<Item>;
  additionalStatsResolver: AdditionalStatsResolver;
  itemInputIdResolver: ItemInputIdResolver<Item, E>;
};

export async function getLeaderboard<T, ItemInput, E>(
  ctx: AppContext,
  {
    constructor,
    field,
    filter,
    additionalStatsResolver,
    itemInputIdResolver,
  }: GetLeaderboardOptions<T, ItemInput, E>
): Promise<Result<Leaderboard, E | LeaderboardItemUnranked>> {
  return safeTry(async function* () {
    const window = yield* await filterToLeaderboardWindow(
      ctx,
      constructor,
      field,
      filter,
      itemInputIdResolver
    );

    const leaderboard = await getLeaderboardRange(ctx, {
      constructor,
      field,
      range: window.range,
      additionalStatsResolver,
    });

    // highlight leaderboard items based on the window
    if (window.highlight !== undefined) {
      for (const item of leaderboard.data) {
        item.highlight = item.position === window.highlight + 1;
      }
    }

    return ok(leaderboard);
  });
}

type LeaderboardRangeOptions<T> = {
  constructor: Constructor<T>;
  field: string;
  range: LeaderboardRange;
  additionalStatsResolver: AdditionalStatsResolver;
};

async function getLeaderboardRange<T>(
  ctx: AppContext,
  { constructor, field, range, additionalStatsResolver }: LeaderboardRangeOptions<T>
): Promise<Leaderboard> {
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

  const additionalStats = await additionalStatsResolver(
    ctx,
    leaderboard.map(({ id }) => id),
    [...additionalFields.filter((k) => k !== field), ...(extraDisplay ? [extraDisplay] : [])]
  );

  const data = leaderboard
    .map((item) => {
      const stats = additionalStats.get(item.id);
      if (!stats) return undefined;

      if (extraDisplay) {
        const extraDisplayValue = stats[extraDisplay] ?? extraDisplayMetadata?.default;
        // Only add the extra display if it exists
        stats.name = extraDisplayValue ? `${extraDisplayValue}§r ${stats.name}` : stats.name;
      }

      const field = formatter ? formatter(item.score) : item.score;

      const additionalValues = additionalFields.map((key, index) => {
        const value = stats[key] ?? additionalFieldMetadata[index].default;

        if (additionalFieldMetadata[index].formatter)
          return additionalFieldMetadata[index].formatter?.(value);

        return value;
      });

      const fields = [];

      if (!hidden) fields.push(field);
      fields.push(...additionalValues);

      return {
        id: item.id,
        fields,
        name: stats.name,
        position: item.index + 1,
      };
    })
    .filter((item) => item !== undefined);

  const missing = leaderboard.length - data.length;

  if (missing > 0) {
    logger.warn(
      `${missing}/${leaderboard.length} rows on ${constructor.name} ${field} from ${range.start}..${range.end} have no document`
    );
  }

  const fields = [];
  if (!hidden) fields.push(fieldName!);
  fields.push(...additionalFieldMetadata.map(({ fieldName }) => fieldName!));

  return {
    name,
    fields,
    data,
    page: range.start / LEADERBOARD_PAGE_SIZE,
  };
}

async function getLeaderboardFromRedis<T>(
  ctx: AppContext,
  constructor: Constructor<T>,
  field: string,
  range: LeaderboardRange,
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

export type GetLeaderboardRankingsOptions<T> = {
  constructor: Constructor<T>;
  fields: string[];
  id: string;
};

export async function getLeaderboardRankings<T>(
  ctx: AppContext,
  { constructor, fields, id }: GetLeaderboardRankingsOptions<T>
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

function getLeaderboardExpiryTime(leaderboard: LeaderboardEnabledMetadata): number {
  if (!leaderboard.resetEvery)
    throw new Error("To get a leaderboard expiry time, `resetEvery` must be specified");

  if (leaderboard.resetEvery === "day")
    return getUnixTime(startOfTomorrow({ in: HYPIXEL_TIME_ZONE }));

  const now = new Date();
  const reset = parse(leaderboard.resetEvery, "EEEE", now, { in: HYPIXEL_TIME_ZONE });

  return getUnixTime(reset > now ? reset : addWeeks(reset, 1));
}
