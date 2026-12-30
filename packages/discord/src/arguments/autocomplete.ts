/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIApplicationCommandOptionChoice } from "discord-api-types/v10";
import {
  type AutocompleteType,
  MAX_AUTOCOMPLETE_CHOICES,
  MAX_AUTOCOMPLETE_NAME_LENGTH,
} from "@statsify/api-client";
import { ApiService } from "#services";
import { Container } from "typedi";

const MAX_CHOICE_NAME_LENGTH = 100;

const apiClient = Container.get(ApiService);

export async function autocompleteNames(
  type: AutocompleteType,
  userId: string,
  option: string
): Promise<APIApplicationCommandOptionChoice[]> {
  const query = option.trim();
  const searched = { name: query, value: query };

  if (query.length > MAX_CHOICE_NAME_LENGTH) return [];
  if (query.length > MAX_AUTOCOMPLETE_NAME_LENGTH[type]) return [searched];

  const names = await apiClient.getAutocomplete(type, userId, query);
  const results = names.map((name) => ({ name, value: name }));

  if (!query || names.some((name) => name.toLowerCase() === query.toLowerCase())) return results;

  return [...results.slice(0, MAX_AUTOCOMPLETE_CHOICES - 1), searched];
}
