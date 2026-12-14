/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { prettify } from "@statsify/util";
import type { AnySchema, Definition, ObjectSchema, RecordSchema, ResetEvery, s } from "./s.ts";
import type { Format } from "./format.ts";

interface BaseLeaderboard {
  fieldName: string;
  name: string;
  additionalFields: string[];
  extraDisplay?: string;
  format?: Format;
  resetEvery?: ResetEvery;
}

export interface DisabledLeaderboard extends BaseLeaderboard {
  enabled: false;
}

export interface EnabledLeaderboard extends BaseLeaderboard {
  enabled: true;
  sort: "ASC" | "DESC";
  limit: number;
  aliases: string[];
  hidden?: boolean;
}

export type Leaderboard = EnabledLeaderboard | DisabledLeaderboard;

export interface Store {
  required: boolean;
  store: boolean;
  serialize: boolean;
  deserialize: boolean;
  default: unknown;
}

export interface Field {
  path: string;
  schema: Exclude<AnySchema, ObjectSchema | RecordSchema<any>>;
  leaderboard: Leaderboard;
  store: Store;
  dependencies?: string[];
}

const getDefault = (schema: AnySchema): unknown => {
  switch (schema.kind) {
    case "number":
      return 0;
    case "string":
      return "";
    case "boolean":
      return false;
    // A missing array has always read back as its element's default, like "" for strings
    case "array":
      return getDefault(schema.element);
    default:
      return undefined;
  }
};

const isRanked = (schema: AnySchema) =>
  schema.kind === "number" && schema.meta.leaderboard?.enabled !== false;

export const isStored = (schema: AnySchema) => isRanked(schema) || schema.meta.store !== false;

const joinPath = (base: string, path: string) => (base ? `${base}.${path}` : path);

function getLeaderboard(schema: AnySchema, key: string, relativeTo: string): Leaderboard {
  const options = schema.meta.leaderboard ?? {};
  const fieldName = options.fieldName ?? prettify(key);

  const base: BaseLeaderboard = {
    fieldName,
    name: options.name ?? fieldName,
    additionalFields: options.additionalFields?.map((path) => joinPath(relativeTo, path)) ?? [],
    extraDisplay: options.extraDisplay && joinPath(relativeTo, options.extraDisplay),
    format: schema.meta.format,
    resetEvery: options.resetEvery,
  };

  if (!isRanked(schema)) return { ...base, enabled: false };

  return {
    ...base,
    enabled: true,
    sort: options.sort ?? "DESC",
    limit: options.limit ?? 5_000,
    aliases: options.aliases ?? [],
    hidden: options.hidden,
  };
}

function getStore(schema: AnySchema): Store {
  return {
    required: !schema.meta.optional,
    store: isStored(schema),
    serialize: !schema.meta.raw,
    deserialize: !schema.meta.raw,
    default: schema.meta.default ?? getDefault(schema),
  };
}

function flattenFields(
  schema: ObjectSchema,
  base: string,
  baseName: string,
  around = new Map<Definition, string>()
): Field[] {
  const fields: Field[] = [];
  const scopes = new Map(around).set(schema.definition, base);

  for (const [key, child] of Object.entries(schema.definition)) {
    // Flattening splits a record into its own keys, with no field of its own
    if (child.kind === "record") continue;

    const path = joinPath(base, key);
    const leaderboard = getLeaderboard(child, key, child.kind === "object" ? path : base);
    const name = [baseName, leaderboard.name].filter(Boolean).join(" ");
    const dependencies = child.meta.computed?.dependencies.map(({ scope, path }) => {
      const scopePath = scopes.get(scope);
      if (scopePath === undefined)
        throw new Error(`"${path}" is read from an object that isn't around this one`);
      return joinPath(scopePath, path);
    });

    if (child.kind !== "object") {
      fields.push({
        path,
        schema: child,
        leaderboard: { ...leaderboard, name },
        store: getStore(child),
        ...(dependencies && { dependencies }),
      });

      continue;
    }

    for (const field of flattenFields(child, path, name, scopes)) {
      field.leaderboard.extraDisplay ??= leaderboard.extraDisplay;
      field.leaderboard.resetEvery ??= leaderboard.resetEvery;
      if (dependencies) field.dependencies = dependencies;

      fields.push(field);
    }
  }

  return fields;
}

const cache = new WeakMap<ObjectSchema, Field[]>();

export function getFields(schema: ObjectSchema): Field[] {
  let fields = cache.get(schema);

  if (!fields) {
    fields = flattenFields(schema, "", "");
    cache.set(schema, fields);
  }

  return fields;
}

const fieldsByPath = new WeakMap<ObjectSchema, Map<string, Field>>();

export function getField(schema: ObjectSchema, path: string): Field | undefined {
  let fields = fieldsByPath.get(schema);

  if (!fields) {
    fields = new Map(getFields(schema).map((field) => [field.path, field]));
    fieldsByPath.set(schema, fields);
  }

  return fields.get(path);
}

export function withDependencies(schema: ObjectSchema, paths: string[]): string[] {
  const found = new Set<string>();

  const add = (path: string) => {
    if (found.has(path)) return;
    found.add(path);

    for (const field of getFields(schema)) {
      if (field.path !== path && !field.path.startsWith(`${path}.`)) continue;
      for (const dependency of field.dependencies ?? []) add(dependency);
    }
  };

  for (const path of paths) add(path);

  // Mongo can't project a path and a path inside it at once
  return [...found].filter((path) => ![...found].some((other) => path.startsWith(`${other}.`)));
}

export function getLeaderboardFields(schema: ObjectSchema) {
  return getFields(schema).filter(
    (field): field is Field & { leaderboard: EnabledLeaderboard } => field.leaderboard.enabled
  );
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;
  const { s } = await import("./s.ts");
  const { ratio } = await import("@statsify/math");

  const Mode = s.object({
    wins: s.number(),
    losses: s.number(),
    wlr() {
      return s.number().computed(ratio, [this.wins, this.losses]).leaderboard({ fieldName: "WLR" });
    },
    coins() {
      return s
        .number()
        .leaderboard({ fieldName: "Tokens", limit: 10, additionalFields: [this.wins] });
    },
    tags: s.array(s.string()),
    seen: s.boolean().optional(),
  });

  const Root = s.object({
    game: s
      .object({
        title: s.string().default("none"),
        overall: Mode,
        extra: s.object({ points: s.number() }).leaderboard({ fieldName: "" }),
      })
      .leaderboard((game) => ({ fieldName: "Game", extraDisplay: game.title })),
  });

  suite("getFields", () => {
    const fields = Object.fromEntries(getFields(Root).map((field) => [field.path, field]));

    it("should flatten paths in order", () => {
      expect(Object.keys(fields)).toEqual([
        "game.title",
        "game.overall.wins",
        "game.overall.losses",
        "game.overall.wlr",
        "game.overall.coins",
        "game.overall.tags",
        "game.overall.seen",
        "game.extra.points",
      ] satisfies s.path<typeof Root>[]);
    });

    it("should fill leaderboard names, columns and limits", () => {
      expect(fields["game.overall.wlr"]).toMatchObject({
        dependencies: ["game.overall.wins", "game.overall.losses"],
        leaderboard: {
          enabled: true,
          fieldName: "WLR",
          name: "Game Overall WLR",
          additionalFields: [],
          extraDisplay: "game.title",
          limit: 5_000,
        },
      });

      expect(fields["game.overall.coins"].leaderboard).toMatchObject({
        name: "Game Overall Tokens",
        limit: 10,
        additionalFields: ["game.overall.wins"],
      });

      expect(fields["game.extra.points"].leaderboard).toMatchObject({
        name: "Game Points",
        limit: 5_000,
      });
      expect(fields["game.title"].leaderboard.enabled).toBe(false);
    });

    it("should fill stored defaults", () => {
      expect(fields["game.title"].store.default).toBe("none");
      expect(fields["game.overall.tags"].store.default).toBe("");
      expect(fields["game.overall.seen"].store).toMatchObject({ required: false, default: false });
    });

    it("should leave records out", () => {
      const Commands = s.object({ name: s.string(), usage: s.record(s.number()) });

      expect(getFields(Commands).map((field) => field.path)).toEqual(["name"] satisfies s.path<
        typeof Commands
      >[]);
    });

    it("should throw on a ref passed down to an object placed outside the one it came from", () => {
      let mode!: ObjectSchema;

      s.object({
        icon: s.string(),
        mode() {
          mode = s.object({ title: s.string().computed((icon) => icon, [this.icon]) });
          return mode;
        },
      });

      expect(() => getFields(s.object({ mode }))).toThrow("isn't around this one");
    });
  });

  suite("withDependencies", () => {
    it("should add what computed fields are built from to the paths a read selects", () => {
      expect(withDependencies(Root, ["game.overall.wlr", "game.extra"])).toEqual([
        "game.overall.wlr",
        "game.overall.wins",
        "game.overall.losses",
        "game.extra",
      ]);

      expect(withDependencies(Root, ["game", "game.overall.wlr"])).toEqual(["game"]);
    });
  });
}
