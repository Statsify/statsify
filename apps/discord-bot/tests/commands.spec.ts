/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/// <reference types="vite/client" />

import { Container } from "typedi";
import { I18nLoaderService, scanCommands } from "@statsify/discord";
import { RestClient } from "tiny-discord";
import { expect, it, suite } from "vitest";
import { join } from "node:path";
import { z } from "zod";
import type { Constructor } from "@statsify/util";

const MAX_COMMAND_CHARACTERS = 4000;
const MAX_OPTIONS = 25;
const LOCALE_KEY = /^[\w-]+(\.[\w-]+)+$/;

// Importing the locales makes `vitest --changed` rerun this for translations.
import.meta.glob("../../../locales/*/*.json", { eager: true });

const modules = import.meta.glob<Record<string, unknown>>("../src/commands/**/*.command.{ts,tsx}", {
  eager: true,
});

Container.set(RestClient, {});

// The loader reads locales relative to the bot's folder.
process.chdir(join(import.meta.dirname, ".."));
await Container.get(I18nLoaderService).init();

const commands = Object.values(modules)
  .flatMap((module) => Object.values(module))
  .filter(
    (value): value is Constructor<object> =>
      typeof value === "function" && !Object.getOwnPropertyDescriptor(value, "prototype")?.writable
  )
  .map((constructor) => scanCommands(Container.get(constructor), constructor).toJSON());

const textSchema = z.string().min(1).max(100);

const descriptionSchema = textSchema.refine(
  (description) => !LOCALE_KEY.test(description),
  "Missing translation"
);

const choiceSchema = z.object({
  name: textSchema,
  value: z.union([z.string().max(100), z.number()]),
});

const optionSchema = z.object({
  name: z
    .string()
    .regex(/^[-_\p{L}\p{N}]{1,32}$/u)
    .lowercase(),
  description: descriptionSchema,
  description_localizations: z.record(z.string(), descriptionSchema),
  choices: z.optional(z.array(choiceSchema).max(MAX_OPTIONS)),
  get options() {
    return z.optional(z.array(optionSchema).max(MAX_OPTIONS));
  },
});

type Option = z.infer<typeof optionSchema>;

function getCharacters(option: Option): number {
  const descriptions = [option.description, ...Object.values(option.description_localizations)];
  const choices = option.choices ?? [];
  const options = option.options ?? [];

  return (
    option.name.length +
    Math.max(...descriptions.map((description) => description.length)) +
    choices.reduce((sum, { name, value }) => sum + name.length + `${value}`.length, 0) +
    options.reduce((sum, child) => sum + getCharacters(child), 0)
  );
}

suite("commands", () => {
  it("should load", () => {
    expect(commands.length).toBeGreaterThan(0);
  });

  it.each(commands)("should fit Discord's limits in /$name", (command) => {
    expect(getCharacters(optionSchema.parse(command))).toBeLessThanOrEqual(MAX_COMMAND_CHARACTERS);
  });
});
