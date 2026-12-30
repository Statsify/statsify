/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AuthRole } from "@statsify/contract";
import { AuthService } from "./auth.service.ts";
import { config } from "@statsify/config";
import { createInterface } from "node:readline/promises";
import { createRedisConnection } from "#redis";
import { once } from "node:events";
import { parseArgs } from "node:util";

const ROLES = Object.keys(AuthRole);
const ROLE_NAMES = Object.fromEntries(Object.entries(AuthRole).map(([name, id]) => [id, name]));

const USAGE = `Usage: pnpm api-key <command>

  create <name> [--key <key>] [--role <role>] [--limit <limit>]
  list
  edit <name> [--rename <name>] [--role <role>] [--limit <limit>]
  delete <name>

Roles: ${ROLES.join(", ")}`;

const CONFIRM_ANSWERS = ["y", "yes"];

const FIELD_OPTIONS = {
  role: { type: "string" },
  limit: { type: "string" },
} as const;

const redis = await createRedisConnection(await config("database.redisUrl"));
const authService = new AuthService(redis);

const parseNamedArgs = (args: string[], options: Record<string, { type: "string" }> = {}) => {
  const { positionals, values } = parseArgs({ args, options, allowPositionals: true });
  if (positionals.length !== 1) throw new Error(USAGE);
  return { name: positionals[0], values };
};

const parseRole = (role: string | undefined) => {
  if (role === undefined) return;
  if (!ROLES.includes(role)) throw new Error(`--role must be one of ${ROLES.join(", ")}`);
  return AuthRole[role as keyof typeof AuthRole];
};

const parseLimit = (limit: string | undefined) => {
  if (limit === undefined) return;
  const value = Number(limit);

  if (limit.trim() === "" || !Number.isInteger(value) || value < 0) {
    throw new Error("--limit must be a whole number");
  }

  return value;
};

const getKeys = async () => {
  const redisKeys = await redis.keys("key:*");

  return Promise.all(
    redisKeys.map(async (redisKey) => ({ redisKey, fields: await redis.hGetAll(redisKey) }))
  );
};

type StoredKey = Awaited<ReturnType<typeof getKeys>>[number];

const findKey = (keys: StoredKey[], name: string) => {
  const key = keys.find(({ fields }) => fields.name === name);
  if (!key) throw new Error(`No key is named ${name}`);
  return key.redisKey;
};

const assertNameFree = (keys: StoredKey[], name: string) => {
  if (keys.some(({ fields }) => fields.name === name)) {
    throw new Error(`A key named ${name} already exists`);
  }
};

const COMMANDS: Record<string, (args: string[]) => Promise<void>> = {
  async create(args) {
    const { name, values } = parseNamedArgs(args, { ...FIELD_OPTIONS, key: { type: "string" } });

    assertNameFree(await getKeys(), name);

    if (values.key !== undefined && (await authService.hasKey(values.key))) {
      throw new Error("That key value is already in use");
    }

    const apiKey = await authService.createKey({
      name,
      apiKey: values.key,
      role: parseRole(values.role),
      limit: parseLimit(values.limit),
    });

    console.log(`Created ${name}: ${apiKey}`);
  },

  async list(args) {
    parseArgs({ args });
    const keys = await getKeys();

    console.table(
      keys.map(({ fields: { name, role, limit, requests } }) => ({
        name,
        role: ROLE_NAMES[role],
        limit,
        requests,
      }))
    );
  },

  async edit(args) {
    const { name, values } = parseNamedArgs(args, { ...FIELD_OPTIONS, rename: { type: "string" } });

    const changes = Object.entries({
      name: values.rename,
      role: parseRole(values.role),
      limit: parseLimit(values.limit),
    }).filter((change): change is [string, string | number] => change[1] !== undefined);

    if (changes.length === 0) throw new Error("Pass --rename, --role or --limit");

    const keys = await getKeys();
    const redisKey = findKey(keys, name);

    if (values.rename !== undefined) assertNameFree(keys, values.rename);

    await redis.hSet(redisKey, Object.fromEntries(changes));
    console.log(`Updated ${name}`);
  },

  async delete(args) {
    const { name } = parseNamedArgs(args);
    const redisKey = findKey(await getKeys(), name);

    const readline = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await Promise.race([
      readline.question(`Delete ${name}? (y/N) `),
      once(readline, "close").then(() => ""),
    ]);
    readline.close();

    if (!CONFIRM_ANSWERS.includes(answer.trim().toLowerCase())) return;

    await redis.del(redisKey);
    console.log(`Deleted ${name}`);
  },
};

const [command = "", ...args] = process.argv.slice(2);

try {
  if (Object.hasOwn(COMMANDS, command)) {
    await COMMANDS[command](args);
  } else {
    console.error(USAGE);
    process.exitCode = 1;
  }
} finally {
  await redis.close();
}
