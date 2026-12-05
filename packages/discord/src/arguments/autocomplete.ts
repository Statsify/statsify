/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIApplicationCommandOptionChoice } from "discord-api-types/v10";
import { MAX_AUTOCOMPLETE_CHOICES } from "@statsify/api-client";

export async function autocompleteNames(
  option: string,
  maxLength: number,
  search: (query: string) => Promise<string[]>
): Promise<APIApplicationCommandOptionChoice[]> {
  const query = option.trim();
  const searched = { name: query, value: query };

  // Discord rejects the whole list when a choice is over 100 characters
  if (query.length > 100) return [];
  if (query.length > maxLength) return [searched];

  const names = await search(query);
  const results = names.map((name) => ({ name, value: name }));

  if (!query || names.some((name) => name.toLowerCase() === query.toLowerCase())) return results;

  return [...results.slice(0, MAX_AUTOCOMPLETE_CHOICES - 1), searched];
}
