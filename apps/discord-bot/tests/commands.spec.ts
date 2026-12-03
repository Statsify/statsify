/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiService, I18nLoaderService, scanCommands } from "@statsify/discord";
import { Container } from "typedi";
import { RestClient } from "tiny-discord";
import { expect, it, suite } from "vitest";
import { fileURLToPath } from "node:url";

const USER_COMMAND = 2;
const MAX_USER_COMMANDS = 15;
const MAX_COMMAND_CHARACTERS = 4000;

// Importing the locales makes `vitest --changed` rerun this for translations.
import.meta.glob("../../../locales/*/*.json", { eager: true });

const modules = import.meta.glob<Record<string, unknown>>("../src/commands/**/*.command.{ts,tsx}", {
  eager: true,
});

const offline = new Proxy({}, { get: () => () => Promise.reject(new Error("offline")) });
Container.set(ApiService, offline);
Container.set(RestClient, offline);

// The loader reads locales relative to the bot's folder.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
await Container.get(I18nLoaderService).init();

const commands = Object.values(modules).flatMap((module) =>
  Object.values(module)
    .filter(
      (value): value is new (...args: never[]) => object =>
        typeof value === "function" &&
        !Object.getOwnPropertyDescriptor(value, "prototype")?.writable
    )
    .map((constructor) => scanCommands(Container.get(constructor), constructor).toJSON())
);

type Localized = Record<string, string> | undefined;

interface Option {
  name: string;
  description?: string;
  description_localizations?: Localized;
  choices?: { name: string; name_localizations?: Localized; value: string | number }[];
  options?: Option[];
}

const longest = (value: string | undefined, localizations: Localized) =>
  Math.max(value?.length ?? 0, ...Object.values(localizations ?? {}).map((text) => text.length));

function textProblems(
  path: string,
  label: string,
  value: unknown,
  max: number,
  localizations: Localized
) {
  const problems = Object.entries({ default: value, ...localizations })
    .filter(([, text]) => typeof text !== "string" || text.length === 0 || text.length > max)
    .map(
      ([locale, text]) =>
        `${path} ${label} in ${locale} must be 1-${max} characters: ${JSON.stringify(text)}`
    );

  if (typeof value === "string" && /^[\w-]+(\.[\w-]+)+$/.test(value))
    problems.push(`${path} ${label} is the raw locale key "${value}"`);

  return problems;
}

function optionProblems(node: Option, path: string): { problems: string[]; size: number } {
  const problems: string[] = [];

  if (!/^[-_\p{Ll}\p{Lo}\p{N}]{3,32}$/u.test(node.name))
    problems.push(`${path} name must be 3-32 lowercase characters: ${JSON.stringify(node.name)}`);

  problems.push(
    ...textProblems(path, "description", node.description, 100, node.description_localizations)
  );

  let size = node.name.length + longest(node.description, node.description_localizations);

  for (const choice of node.choices ?? []) {
    const choicePath = `${path} choice ${JSON.stringify(choice.value)}`;
    problems.push(...textProblems(choicePath, "name", choice.name, 100, choice.name_localizations));

    if (typeof choice.value === "string" && choice.value.length > 32)
      problems.push(`${choicePath} value must be at most 32 characters`);

    size += longest(choice.name, choice.name_localizations) + String(choice.value).length;
  }

  for (const option of node.options ?? []) {
    const child = optionProblems(option, `${path} ${option.name}`);
    problems.push(...child.problems);
    size += child.size;
  }

  return { problems, size };
}

suite("commands", () => {
  it("should load", () => {
    expect(commands.length).toBeGreaterThan(0);
  });

  it("should fit Discord's limits in every locale", () => {
    const problems = commands
      .filter((command) => command.type !== USER_COMMAND)
      .flatMap((command) => {
        const { problems, size } = optionProblems(command, `/${command.name}`);

        if (size > MAX_COMMAND_CHARACTERS)
          problems.push(`/${command.name} uses ${size} of ${MAX_COMMAND_CHARACTERS} characters`);

        return problems;
      });

    expect(problems).toEqual([]);
  });

  it("should keep user commands within Discord's limits", () => {
    const userCommands = commands.filter((command) => command.type === USER_COMMAND);

    expect(userCommands.length).toBeLessThanOrEqual(MAX_USER_COMMANDS);

    for (const command of userCommands) {
      expect(command.name.length).toBeLessThanOrEqual(32);
      expect(command.description).toBeUndefined();
      expect(command.options).toBeUndefined();
    }
  });
});
