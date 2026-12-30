/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { TagNotFoundError } from "@statsify/contract";
import { nullableToResult } from "../result.ts";
import type { AppContext } from "../orpc.ts";
import type { Result } from "neverthrow";
import type { Tag } from "@statsify/schemas";

export async function getTags(ctx: AppContext): Promise<Tag[]> {
  return ctx.tags.find().lean().exec();
}

export async function getTag(
  ctx: AppContext,
  name: string
): Promise<Result<Tag, TagNotFoundError>> {
  const tag = await ctx.tags.findOne({ name }).lean().exec();
  return nullableToResult(tag, () => new TagNotFoundError());
}

export async function saveTag(ctx: AppContext, tag: Tag) {
  await ctx.tags.replaceOne({ name: tag.name }, tag, { upsert: true }).exec();
}

export async function deleteTag(
  ctx: AppContext,
  name: string
): Promise<Result<Tag, TagNotFoundError>> {
  const tag = await ctx.tags.findOneAndDelete({ name }).lean().exec();
  return nullableToResult(tag, () => new TagNotFoundError());
}
