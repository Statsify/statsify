/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/// <reference types="vite/client" />

import { Container } from "typedi";
import { ApplicationCommandType } from "discord-api-types/v10";
import {
  I18nLoaderService,
  isCommandClass,
  scanCommands,
  scanContextMenu,
} from "@statsify/discord";
import { RestClient } from "tiny-discord";
import { expect, it, suite } from "vitest";
import { join } from "node:path";
import { z } from "zod";

const MAX_COMMAND_CHARACTERS = 4000;
const MAX_OPTIONS = 25;
const MAX_USER_COMMANDS = 15;
const LOCALE_KEY = /^[\w-]+(\.[\w-]+)+$/;

// importing the locales makes `vitest --changed` rerun this for translations.
import.meta.glob("../../../locales/*/*.json", { eager: true });

const modules = import.meta.glob<Record<string, unknown>>("../src/commands/**/*.command.{ts,tsx}", {
  eager: true,
});

Container.set(RestClient, {});

process.chdir(join(import.meta.dirname, ".."));
await Container.get(I18nLoaderService).init();

const constructors = Object.values(modules)
  .flatMap((module) => Object.values(module))
  .filter(isCommandClass);

const commands = constructors
  .map((constructor) => scanCommands(Container.get(constructor), constructor))
  .filter((command) => command !== undefined)
  .map((command) => command.toJSON());

const userCommands = constructors
  .map((constructor) => scanContextMenu(Container.get(constructor), constructor))
  .filter((command) => command !== undefined)
  .map((command) => command.toJSON());

const textSchema = z.string().min(1).max(100);

const translatedSchema = z
  .string()
  .min(1)
  .refine((text) => !LOCALE_KEY.test(text), "Locale key missing from en-US");

const descriptionSchema = translatedSchema.max(100);
const userCommandNameSchema = translatedSchema.max(32);

const userCommandSchema = z.object({
  name: userCommandNameSchema,
  name_localizations: z.record(z.string(), userCommandNameSchema),
  type: z.literal(ApplicationCommandType.User),
  description: z.undefined(),
  options: z.undefined(),
});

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

  it("should fit Discord's user command limit", () => {
    expect(userCommands.length).toBeLessThanOrEqual(MAX_USER_COMMANDS);
  });

  it.each(userCommands)("should fit Discord's user command rules in $name", (command) => {
    expect(() => userCommandSchema.parse(command)).not.toThrow();
  });
});
