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
import type { Constructor } from "@statsify/util";

const MAX_COMMAND_CHARACTERS = 4000;
const MAX_OPTIONS = 25;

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

interface Option {
  name: string;
  description: string;
  description_localizations: Record<string, string>;
  choices?: { name: string; value: string | number }[];
  options?: Option[];
}

const getOptions = (option: Option): Option[] => [
  option,
  ...(option.options ?? []).flatMap(getOptions),
];

suite("commands", () => {
  it("should load", () => {
    expect(commands.length).toBeGreaterThan(0);
  });

  it.each(commands)("should fit Discord's limits in /$name", (command) => {
    let size = 0;

    for (const option of getOptions(command)) {
      const descriptions = [option.description, ...Object.values(option.description_localizations)];
      const choices = option.choices ?? [];

      expect.soft(option.name).toMatch(/^[-_\p{L}\p{N}]{3,32}$/u);
      expect.soft(option.name).toBe(option.name.toLowerCase());
      expect.soft(option.description).not.toMatch(/^[\w-]+(\.[\w-]+)+$/);
      expect.soft(option.options?.length ?? 0).toBeLessThanOrEqual(MAX_OPTIONS);
      expect.soft(choices.length).toBeLessThanOrEqual(MAX_OPTIONS);

      for (const text of [...descriptions, ...choices.map((choice) => choice.name)]) {
        expect.soft(text.length, text).toBeGreaterThan(0);
        expect.soft(text.length, text).toBeLessThanOrEqual(100);
      }

      const values = choices.map((choice) => choice.value);

      for (const value of values.filter((value) => typeof value === "string"))
        expect.soft(value.length, value).toBeLessThanOrEqual(32);

      size += option.name.length + Math.max(...descriptions.map((text) => text.length));
      size += choices.reduce((sum, { name, value }) => sum + name.length + `${value}`.length, 0);
    }

    expect(size).toBeLessThanOrEqual(MAX_COMMAND_CHARACTERS);
  });
});
