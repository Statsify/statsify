/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import type { Flatten } from "@statsify/util";
import {
  type EnabledLeaderboard,
  HYPIXEL_TIME_ZONE,
  type ModelSchema,
  getField,
  getLeaderboardFields,
} from "@statsify/schemas";
import { LeaderboardQuery } from "@statsify/api-client";
import { ORPCError } from "@orpc/server";
import type { RedisClient } from "#redis";
import { addWeeks, getUnixTime, parse, startOfTomorrow } from "date-fns";
import { rootLogger } from "../logger.ts";

export type LeaderboardAdditionalStats = Record<string, any> & { name: string };

const logger = rootLogger.child({ context: "LeaderboardService" });

const getLeaderboardField = (schema: ModelSchema, path: string) => {
  const field = getField(schema, path);
  if (!field) throw new Error(`${path} is not a field for ${schema.name}`);
  return field;
};

const getEnabledLeaderboard = (schema: ModelSchema, path: string) => {
  const { leaderboard } = getLeaderboardField(schema, path);

  if (!leaderboard.enabled)
    throw new Error(`${path} is not a leaderboard field for ${schema.name}`);

  return leaderboard;
};

export abstract class LeaderboardService {
  protected readonly redis: RedisClient;

  constructor(redis: RedisClient) {
    this.redis = redis;
  }

  async addLeaderboards<T>(
    schema: ModelSchema,
    instance: Flatten<T>,
    idField: keyof T,
    remove = false
  ) {
    const fields = getLeaderboardFields(schema);
    const pipeline = this.redis.multi();
    const name = schema.name.toLowerCase();

    const id = instance[idField] as unknown as string;

    for (const { path, leaderboard } of fields) {
      const value = (instance as Record<string, unknown>)[path];
      const key = `${name}.${path}`;

      if (remove || value === 0 || Number.isNaN(value) || typeof value !== "number") {
        pipeline.zRem(key, id);
        continue;
      }

      pipeline.zAdd(key, { score: value, value: id });

      if (leaderboard.resetEvery) {
        const time = this.#getLeaderboardExpiryTime(leaderboard);
        pipeline.expireAt(key, time);
      }
    }

    await Sentry.startSpan({ op: "redis", name: `add ${schema.name} leaderboards` }, () =>
      pipeline.execAsPipeline()
    );
  }

  async getLeaderboard(
    schema: ModelSchema,
    field: string,
    input: number | string,
    type: LeaderboardQuery
  ) {
    const PAGE_SIZE = 10;

    const { fieldName, additionalFields, extraDisplay, format, sort, name, hidden } =
      getEnabledLeaderboard(schema, field);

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
        highlight = await this.#searchLeaderboardValue(schema, field, input as number, sort);
        top = highlight - (highlight % PAGE_SIZE);
        bottom = top + PAGE_SIZE;
        break;
    }

    const leaderboard = await this.getLeaderboardFromRedis(schema, field, top, bottom - 1, sort);

    const additionalFieldMetadata = additionalFields.map((k) => getLeaderboardField(schema, k));

    const extraDisplayMetadata = extraDisplay
      ? getLeaderboardField(schema, extraDisplay)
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
        const extraDisplayValue = stats[extraDisplay] ?? extraDisplayMetadata?.store.default;
        // Only add the extra display if it exists
        stats.name = extraDisplayValue ? `${extraDisplayValue}§r ${stats.name}` : stats.name;
      }

      const field = format ? format.format(doc.score) : doc.score;

      const additionalValues = additionalFields.map((key, index) => {
        const { leaderboard, store } = additionalFieldMetadata[index];
        const value = stats[key] ?? store.default;

        if (leaderboard.format) return leaderboard.format.format(value);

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
        `${missing} of ${leaderboard.length} rows on ${schema.name} ${field} page ${top / PAGE_SIZE} have no document`
      );
    }

    const fields = [];
    if (!hidden) fields.push(fieldName);
    fields.push(...additionalFieldMetadata.map(({ leaderboard }) => leaderboard.fieldName));

    return {
      name,
      fields,
      data,
      page: top / PAGE_SIZE,
    };
  }

  async getLeaderboardRankings(schema: ModelSchema, fields: string[], id: string) {
    const pipeline = this.redis.multi();
    const schemaName = schema.name.toLowerCase();

    const leaderboardFields: EnabledLeaderboard[] = [];

    for (const field of fields) {
      const metadata = getEnabledLeaderboard(schema, field);
      leaderboardFields.push(metadata);

      const key = `${schemaName}.${field}`;

      pipeline.zScore(key, id);

      if (metadata.sort === "ASC") {
        pipeline.zRank(key, id);
      } else {
        pipeline.zRevRank(key, id);
      }
    }

    const responses = await Sentry.startSpan(
      { op: "redis", name: `get ${schema.name} rankings` },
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

      const formattedValue = metadata.format ? metadata.format.format(numberValue) : numberValue;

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

  private async getLeaderboardFromRedis(
    schema: ModelSchema,
    field: string,
    top: number,
    bottom: number,
    sort = "DESC"
  ) {
    const name = schema.name.toLowerCase();
    field = `${name}.${field}`;

    const scores = await Sentry.startSpan(
      { op: "redis", name: `get ${schema.name} leaderboards` },
      () =>
        this.redis.zRangeWithScores(field, top, bottom, sort === "ASC" ? undefined : { REV: true })
    );

    return scores.map(({ value, score }, i) => ({ id: value, score, index: i + top }));
  }

  async #searchLeaderboardValue(
    schema: ModelSchema,
    field: string,
    value: number,
    sort: EnabledLeaderboard["sort"]
  ) {
    const key = `${schema.name.toLowerCase()}.${field}`;
    const [min, max] = sort === "ASC" ? ["-inf", `(${value}`] : [`(${value}`, "+inf"];

    const [position, size] = await Sentry.startSpan(
      { op: "redis", name: `search ${schema.name} leaderboards` },
      () => this.redis.multi().zCount(key, min, max).zCard(key).execAsPipelineTyped()
    );

    if (position >= size) throw new ORPCError("NOT_FOUND", { message: "value" });

    return position;
  }

  #getLeaderboardExpiryTime(leaderboard: EnabledLeaderboard): number {
    if (!leaderboard.resetEvery)
      throw new Error("To get a leaderboard expiry time, `resetEvery` must be specified");

    if (leaderboard.resetEvery === "day")
      return getUnixTime(startOfTomorrow({ in: HYPIXEL_TIME_ZONE }));

    const now = new Date();
    const reset = parse(leaderboard.resetEvery, "EEEE", now, { in: HYPIXEL_TIME_ZONE });

    return getUnixTime(reset > now ? reset : addWeeks(reset, 1));
  }
}
