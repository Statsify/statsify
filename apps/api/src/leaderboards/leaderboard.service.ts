/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import { Constructor, Flatten } from "@statsify/util";
import { InjectRedis, pipelineValues } from "#redis";
import { Injectable } from "@nestjs/common";
import {
  HYPIXEL_TIME_ZONE,
  type LeaderboardEnabledMetadata,
  getLeaderboardField,
  getLeaderboardFields,
} from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { Logger } from "@statsify/logger";
import { Redis } from "ioredis";
import { addWeeks, getUnixTime, parse, startOfTomorrow } from "date-fns";

const getDepthBucket = (position: number) => {
  let bucket = 10;
  while (bucket < position) bucket *= 10;
  return bucket;
};

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

@Injectable()
export abstract class LeaderboardService {
  readonly #logger = new Logger("LeaderboardService");

  protected readonly redis: Redis;

  constructor(@InjectRedis() redis: Redis) {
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

    const pipeline = this.redis.pipeline();
    const name = constructor.name.toLowerCase();

    const id = instance[idField] as unknown as string;

    for (const [field, metadata] of fields) {
      const value = instance[field] as unknown as number;
      const key = `${name}.${String(field)}`;

      if (remove || value === 0 || Number.isNaN(value) || typeof value !== "number") {
        pipeline.zrem(key, id);
        continue;
      }

      pipeline.zadd(key, value, id);

      if (metadata.leaderboard.enabled && metadata.leaderboard.resetEvery) {
        const time = this.#getLeaderboardExpiryTime(metadata.leaderboard);
        pipeline.expireat(key, time);
      }
    }

    const results = await pipeline.exec();

    child?.finish();

    pipelineValues(results);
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
    } = getLeaderboardField(
      constructor,
      field
    ) as LeaderboardEnabledMetadata;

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
        top = highlight - (highlight % 10);
        bottom = top + PAGE_SIZE;
        break;
      }
      case LeaderboardQuery.POSITION: {
        const position = (input as number) - 1;
        highlight = position;
        top = position - (position % 10);
        bottom = top + PAGE_SIZE;
        break;
      }
    }

    this.countDemand(constructor, "page", [[field, (highlight ?? top) + 1]]);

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

    const extraDisplayMetadata = extraDisplay ?
      getLeaderboardField(constructor, extraDisplay, false) :
      undefined;

    const additionalStats = await this.getAdditionalStats(
      leaderboard.map(({ id }) => id),
      [
        ...additionalFields.filter((k) => k !== field),
        ...(extraDisplay ? [extraDisplay] : []),
      ]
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

  async getLeaderboardRankings<T>(
    constructor: Constructor<T>,
    fields: string[],
    id: string
  ) {
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();

    const child = transaction?.startChild({
      op: "redis",
      description: `get ${constructor.name} rankings`,
    });

    const pipeline = this.redis.pipeline();
    const constructorName = constructor.name.toLowerCase();

    const leaderboardFields: LeaderboardEnabledMetadata[] = [];

    for (const field of fields) {
      const metadata = getLeaderboardField(constructor, field);
      leaderboardFields.push(metadata);

      const key = `${constructorName}.${field}`;

      pipeline.zscore(key, id);

      if (metadata.sort === "ASC") {
        pipeline.zrank(key, id);
      } else {
        pipeline.zrevrank(key, id);
      }
    }

    const results = await pipeline.exec();

    child?.finish();

    const responses = pipelineValues(results);
    const rankings = [];

    for (let i = 0; i < responses.length; i += 2) {
      const rank = responses[i + 1];
      const value = responses[i];

      if (rank === null || !value) continue;

      const index = i / 2;
      const metadata = leaderboardFields[index];

      if (Number(rank) >= metadata.limit) continue;

      const numberValue = Number(value);

      const formattedValue = metadata.formatter ?
        metadata.formatter(numberValue) :
        numberValue;

      rankings.push({
        field: fields[index],
        rank: Number(rank) + 1,
        value: formattedValue,
        name: metadata.name,
      });
    }

    return rankings;
  }

  public countDemand<T>(
    constructor: Constructor<T>,
    request: "page" | "rankings",
    positions: [field: string, position: number][]
  ) {
    const month = new Date().toISOString().slice(0, 7);
    const key = `leaderboard-demand:${request}:${month}`;
    const name = constructor.name.toLowerCase();

    const counters = new Set(
      positions.map(([field, position]) => `${name}.${field}:${getDepthBucket(position)}`)
    );

    const pipeline = this.redis.pipeline();

    for (const counter of counters) pipeline.hincrby(key, counter, 1);

    // A failed count must not fail the read it counts
    pipeline
      .exec()
      .then(pipelineValues)
      .catch((error) => this.#logger.error(error));
  }

  protected abstract searchLeaderboardInput(
    input: string,
    field: string
  ): Promise<number>;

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

    const scores = await (sort === "ASC" ?
      this.redis.zrange(field, top, bottom, "WITHSCORES") :
      this.redis.zrevrange(field, top, bottom, "WITHSCORES"));

    child?.finish();

    const response: { id: string; score: number; index: number }[] = [];

    for (let i = 0; i < scores.length; i += 2) {
      const id = scores[i];
      const score = Number(scores[i + 1]);

      response.push({ id, score, index: i / 2 + top });
    }

    return response;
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
