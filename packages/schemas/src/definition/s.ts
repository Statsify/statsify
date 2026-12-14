/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Format } from "./format.ts";
import type { ColorCode } from "../color.ts";

declare const TYPES: unique symbol;
declare const OPTIONAL: unique symbol;
declare const SET_LATER: unique symbol;
declare const NULLABLE: unique symbol;
declare const COMPUTED: unique symbol;
declare const REF: unique symbol;

export type ResetEvery =
  | "day"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

interface Types<Output, Input> {
  readonly [TYPES]: { output: Output; input: Input };
}

// Another field, read through `this` in an object's methods or given to its `.leaderboard()`.
// A method can pass its refs to the objects it builds, but only `.computed()` reads them there
export type Ref<S extends AnySchema = AnySchema> = Types<s.infer<S>, s.input<S>> & {
  readonly [REF]: true;
};

type RefOf<E> =
  E extends ObjectSchema<infer D>
    ? Ref<E> & Refs<D>
    : E extends AnySchema
      ? Ref<E>
      : E extends () => infer R
        ? RefOf<R>
        : never;

export type Refs<E> = { [K in keyof E]: RefOf<E[K]> };

type Values<R extends Ref[]> = { [I in keyof R]: R[I][typeof TYPES]["output"] };

const PATH = Symbol("path");
const SCOPE = Symbol("scope");

// Any property of a ref is a ref to that field: `this.overall.wins` reads as "overall.wins"
const ref = (scope: Definition, path: string): any =>
  new Proxy(
    {},
    {
      get: (_, key) => {
        if (key === PATH) return path;
        if (key === SCOPE) return scope;
        if (typeof key === "string") return ref(scope, path ? `${path}.${key}` : key);
      },
    }
  );

const getRefPath = (field: Ref) => (field as unknown as Record<typeof PATH, string>)[PATH];

const toDependency = (field: Ref): Dependency => ({
  scope: (field as unknown as Record<typeof SCOPE, Definition>)[SCOPE],
  path: getRefPath(field),
});

interface LeaderboardOptions {
  enabled?: boolean;
  fieldName?: string;
  // Replaces `fieldName` in the full name, which joins every name on the path
  name?: string;
  limit?: number;
  sort?: "ASC" | "DESC";
  hidden?: boolean;
  aliases?: string[];
  additionalFields?: Ref[];
  extraDisplay?: Ref;
  resetEvery?: ResetEvery;
}

// An object's names join the path, and its other options pass down to boards that don't set theirs
type ObjectLeaderboardOptions = Pick<
  LeaderboardOptions,
  "fieldName" | "name" | "extraDisplay" | "resetEvery"
>;

// Paths relative to the field's object, or for an object's own options, to the object
type LeaderboardMetadata = Omit<LeaderboardOptions, "additionalFields" | "extraDisplay"> & {
  additionalFields?: string[];
  extraDisplay?: string;
};

interface IndexOptions {
  unique?: boolean;
  sparse?: boolean;
  expires?: number;
}

export interface Dependency {
  scope: Definition;
  path: string;
}

interface ComputedMetadata {
  compute: (...values: any[]) => unknown;
  dependencies: Dependency[];
}

interface Metadata {
  color?: ColorCode;
  format?: Format;
  leaderboard?: LeaderboardMetadata;
  computed?: ComputedMetadata;
  subtractInSessions?: true;
  default?: unknown;
  optional?: true;
  store?: false;
  raw?: true;
  index?: IndexOptions;
  lowercase?: true;
  defaultNow?: true;
}

export interface Optional {
  readonly [OPTIONAL]: true;
}

export interface Computed {
  readonly [COMPUTED]: true;
}

export interface SetLater {
  readonly [SET_LATER]: true;
}

export interface Nullable {
  readonly [NULLABLE]: true;
}

export abstract class Schema<Output = unknown, Input = Output> implements Types<Output, Input> {
  declare readonly [TYPES]: { output: Output; input: Input };
  abstract readonly kind: string;
  readonly meta: Metadata = {};

  computed<const Dependencies extends Ref[]>(
    compute: (...values: Values<Dependencies>) => Output,
    dependencies: Dependencies
  ) {
    return this.with({
      computed: { compute, dependencies: dependencies.map(toDependency) },
    }) as this & Computed;
  }

  default(value: Output) {
    return this.with({ default: value });
  }

  optional() {
    return this.with({ optional: true }) as this & Optional;
  }

  // Required, but filled in after parsing, like a guild member's name
  setLater() {
    return this as this & SetLater;
  }

  nullable() {
    return this as this & Nullable;
  }

  store(store: false) {
    return this.with({ store });
  }

  // Written and read back as is, with no default dropped or filled in
  raw() {
    return this.with({ raw: true });
  }

  index(index: IndexOptions = {}) {
    return this.with({ index });
  }

  protected with(meta: Metadata): this {
    const copy = Object.create(Object.getPrototypeOf(this)) as this;
    return Object.assign(copy, this, { meta: { ...this.meta, ...meta } });
  }

  protected withLeaderboard({ additionalFields, extraDisplay, ...options }: LeaderboardOptions) {
    return this.with({
      leaderboard: {
        ...this.meta.leaderboard,
        ...options,
        ...(additionalFields && { additionalFields: additionalFields.map(getRefPath) }),
        ...(extraDisplay && { extraDisplay: getRefPath(extraDisplay) }),
      },
    });
  }
}

// Hypixel leaves out stats a player never earned, and those read back as 0
export class NumberSchema<T extends number = number> extends Schema<T, T | undefined> {
  readonly kind = "number";

  color(color: ColorCode) {
    return this.with({ color });
  }

  format(format: Format) {
    return this.with({ format });
  }

  leaderboard(leaderboard: LeaderboardOptions | false) {
    return this.withLeaderboard(leaderboard === false ? { enabled: false } : leaderboard);
  }

  subtractInSessions() {
    return this.with({ subtractInSessions: true });
  }
}

export class StringSchema<T extends string = string> extends Schema<T> {
  readonly kind = "string";

  leaderboard(leaderboard: Pick<LeaderboardOptions, "fieldName" | "name">) {
    return this.withLeaderboard(leaderboard);
  }

  lowercase() {
    return this.with({ lowercase: true });
  }
}

export class BooleanSchema extends Schema<boolean> {
  readonly kind = "boolean";
}

export class DateSchema extends Schema<Date> {
  readonly kind = "date";

  defaultNow() {
    return this.with({ defaultNow: true }).setLater();
  }
}

export class ArraySchema<E extends AnySchema> extends Schema<s.infer<E>[], s.input<E>[]> {
  readonly kind = "array";
  readonly element: E;

  constructor(element: E) {
    super();
    this.element = element;
  }
}

export class RecordSchema<E extends AnySchema> extends Schema<
  Record<string, s.infer<E>>,
  Record<string, s.input<E>>
> {
  readonly kind = "record";
  readonly element: E;

  constructor(element: E) {
    super();
    this.element = element;
  }
}

export type Definition = Record<string, AnySchema>;

export class ObjectSchema<D extends Definition = Definition> extends Schema<
  OutputOf<D>,
  InputOf<D>
> {
  readonly kind = "object";
  readonly definition: D;

  constructor(definition: D) {
    super();
    this.definition = definition;
  }

  leaderboard(
    leaderboard:
      | Omit<ObjectLeaderboardOptions, "extraDisplay">
      | ((fields: Refs<D>) => ObjectLeaderboardOptions)
  ) {
    return this.withLeaderboard(
      typeof leaderboard === "function" ? leaderboard(ref(this.definition, "")) : leaderboard
    );
  }
}

export class ModelSchema<
  Name extends string = string,
  D extends Definition = Definition,
> extends ObjectSchema<D> {
  readonly name: Name;

  constructor(name: Name, definition: D) {
    super(definition);
    this.name = name;
  }
}

export type AnySchema =
  | NumberSchema
  | StringSchema
  | BooleanSchema
  | DateSchema
  | ArraySchema<any>
  | RecordSchema<any>
  | ObjectSchema<any>;

type Simplify<T> = { [K in keyof T]: T[K] } & {};

// Any schema could be nullable: a function taking any object, like toMongoose, takes nulls
type Null<S> = [S] extends [Nullable] ? null : [AnySchema] extends [S] ? null : never;

type OutputOf<D extends Definition> = Simplify<
  { [K in keyof D as D[K] extends Optional ? never : K]: s.infer<D[K]> | Null<D[K]> } & {
    [K in keyof D as D[K] extends Optional ? K : never]?: s.infer<D[K]> | Null<D[K]>;
  }
>;

type InputOf<D extends Definition> = Simplify<
  {
    [K in keyof D as D[K] extends Computed ? never : D[K] extends Optional | SetLater ? never : K]:
      | s.input<D[K]>
      | Null<D[K]>;
  } & {
    [
      K in keyof D as D[K] extends Computed ? never : D[K] extends Optional | SetLater ? K : never
    ]?: s.input<D[K]> | Null<D[K]>;
  }
>;

type Entry = AnySchema | (() => AnySchema);

// Constraining E to Entry would type `this` as the constraint. E stays loose, and a bad entry
// becomes a missing key named after it instead
type Entries<E extends Record<string, any>> = E &
  ThisType<Refs<E>> & {
    [K in keyof E as E[K] extends Entry ? K : `Error: "${K & string}" is not a schema`]-?: E[K];
  };

type Resolve<E extends Record<string, any>> = {
  [K in keyof E]: E[K] extends (() => infer R extends AnySchema) ? R : Extract<E[K], AnySchema>;
};

// The definition is the refs' scope: it's filled in place, and `with()` copies share it
function resolve<E extends Record<string, any>>(entries: E) {
  const definition: Definition = {};
  const fields = ref(definition, "");

  for (const [key, entry] of Object.entries(entries)) {
    definition[key] = typeof entry === "function" ? entry.call(fields) : entry;
  }

  return definition as Resolve<E>;
}

// Lists keep their order, where vitest's swc jsonify sorts the keys of a large object literal
type Keyed = string | { property: string };

type KeyOf<T extends Keyed> = T extends { property: infer K extends string } ? K : T;

type PathOf<D extends Definition> = {
  [K in keyof D & string]: D[K] extends ObjectSchema<infer C>
    ? `${K}.${PathOf<C>}`
    : D[K] extends RecordSchema<any>
      ? never
      : K;
}[keyof D & string];

export namespace s {
  export type infer<S extends AnySchema> = S[typeof TYPES]["output"];
  export type input<S extends AnySchema> = S[typeof TYPES]["input"];
  export type path<S extends ObjectSchema> = S extends ObjectSchema<infer D> ? PathOf<D> : never;
}

export const s = {
  number: <T extends number = number>() => new NumberSchema<T>(),
  string: <T extends string = string>() => new StringSchema<T>(),
  boolean: () => new BooleanSchema(),
  date: () => new DateSchema(),
  array: <E extends AnySchema>(element: E) => new ArraySchema(element),
  record: <E extends AnySchema>(element: E) => new RecordSchema(element),

  object: <E extends Record<string, any>>(entries: Entries<E>) =>
    new ObjectSchema(resolve<E>(entries)),

  fields: <E extends Record<string, any>>(entries: Entries<E>): E => entries,

  // oxlint-disable-next-line statsify-style/no-readonly-collection-types -- `as const` lists
  keyed: <const T extends Keyed, F>(items: readonly T[], field: (item: T) => F) =>
    Object.fromEntries(
      items.map((item) => [typeof item === "string" ? item : item.property, field(item)])
    ) as { [I in T as KeyOf<I>]: F },

  model: <Name extends string, E extends Record<string, any>>(name: Name, entries: Entries<E>) =>
    new ModelSchema(name, resolve<E>(entries)),
};
