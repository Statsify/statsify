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
  type LeaderboardSort,
  getLeaderboardField,
  getLeaderboardFields,
} from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { Logger } from "@statsify/logger";
import { ORPCError } from "@orpc/server";
import type { RedisClient } from "#redis";
import { addWeeks, getUnixTime, parse, startOfTomorrow } from "date-fns";

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

export abstract class LeaderboardService {
  readonly #logger = new Logger("LeaderboardService");

  protected readonly redis: RedisClient;

  constructor(redis: RedisClient) {
    this.redis = redis;
  }

  async addLeaderboards<T>(
    constructor: Constructor<T>,
    instance: Flatten<T>,
    idField: keyof T,
    remove = false
  ) {
    const fields = getLeaderboardFields(constructor);
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

    const child = transaction?.startChild({
      op: "redis",
      description: `add ${constructor.name} leaderboards`,
    });

    const pipeline = this.redis.multi();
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
        const time = this.#getLeaderboardExpiryTime(metadata.leaderboard);
        pipeline.expireAt(key, time);
      }
    }

    await pipeline.execAsPipeline();

    child?.finish();
  }

  async getLeaderboard<T>(
    constructor: Constructor<T>,
    field: string,
    input: number | string,
    type: LeaderboardQuery
  ) {
    const PAGE_SIZE = 10;

    const {
      fieldName,
      additionalFields = [],
      extraDisplay,
      formatter,
      sort,
      name,
      hidden,
    } = getLeaderboardField(constructor, field) as LeaderboardEnabledMetadata;

    let top: number;
    let bottom: number;
    let highlight: number | undefined = undefined;

    switch (type) {
      case LeaderboardQuery.PAGE:
        top = (input as number) * PAGE_SIZE;
        bottom = top + PAGE_SIZE;
        break;

      case LeaderboardQuery.INPUT: {
        const ranking = await this.searchLeaderboardInput(input as string, field);
        highlight = ranking - 1;
        top = highlight - (highlight % PAGE_SIZE);
        bottom = top + PAGE_SIZE;
        break;
      }
      case LeaderboardQuery.POSITION: {
        const position = (input as number) - 1;
        highlight = position;
        top = position - (position % PAGE_SIZE);
        bottom = top + PAGE_SIZE;
        break;
      }
      case LeaderboardQuery.VALUE:
        highlight = await this.#searchLeaderboardValue(constructor, field, input as number, sort);
        top = highlight - (highlight % PAGE_SIZE);
        bottom = top + PAGE_SIZE;
        break;
    }

    const leaderboard = await this.getLeaderboardFromRedis(
      constructor,
      field,
      top,
      bottom - 1,
      sort
    );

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
      page: top / PAGE_SIZE,
    };
  }

  async getLeaderboardRankings<T>(constructor: Constructor<T>, fields: string[], id: string) {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

    const child = transaction?.startChild({
      op: "redis",
      description: `get ${constructor.name} rankings`,
    });

    const pipeline = this.redis.multi();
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

  protected abstract searchLeaderboardInput(input: string, field: string): Promise<number>;

  protected abstract getAdditionalStats(
    ids: string[],
    fields: string[]
  ): Promise<Map<string, LeaderboardAdditionalStats>>;

  private async getLeaderboardFromRedis<T>(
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

    const scores = await this.redis.zRangeWithScores(
      field,
      top,
      bottom,
      sort === "ASC" ? undefined : { REV: true }
    );

    child?.finish();

    return scores.map(({ value, score }, i) => ({ id: value, score, index: i + top }));
  }

  async #searchLeaderboardValue(
    constructor: Constructor,
    field: string,
    value: number,
    sort: LeaderboardSort
  ) {
    const key = `${constructor.name.toLowerCase()}.${field}`;
    const [min, max] = sort === "ASC" ? ["-inf", `(${value}`] : [`(${value}`, "+inf"];

    const [position, size] = await this.redis
      .multi()
      .zCount(key, min, max)
      .zCard(key)
      .execAsPipelineTyped();

    if (position >= size) throw new ORPCError("NOT_FOUND", { message: "value" });

    return position;
  }

  #getLeaderboardExpiryTime(leaderboard: LeaderboardEnabledMetadata): number {
    if (!leaderboard.resetEvery)
      throw new Error("To get a leaderboard expiry time, `resetEvery` must be specified");

    if (leaderboard.resetEvery === "day")
      return getUnixTime(startOfTomorrow({ in: HYPIXEL_TIME_ZONE }));

    const now = new Date();
    const reset = parse(leaderboard.resetEvery, "EEEE", now, { in: HYPIXEL_TIME_ZONE });

    return getUnixTime(reset > now ? reset : addWeeks(reset, 1));
  }
}
