/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import chalk from "chalk";
import inquirer from "inquirer";
import { AuthRole } from "./auth.role.js";
import { Redis } from "ioredis";
import { config } from "@statsify/util";
import { createHash, randomUUID } from "node:crypto";

const redis = new Redis(await config("database.redisUrl"));

interface NewKey {
  name: string;
  key: string;
  role: keyof typeof AuthRole;
  limit: number;
}

const inquirerLogger = (title: string, message: string, newLine = true) => {
  console.log(
    `${newLine ? "\n" : ""}${chalk.magenta("!")} ${chalk.bold(title)} ${chalk.magenta(message)}`
  );
};

const inquirerConfirmation = async (message = "Are you sure?", selected = true) =>
  (
    await inquirer.prompt([
      {
        type: "confirm",
        name: "confirmation",
        message,
        default: selected,
      },
    ])
  ).confirmation;

// TODO unify functions (one createKey)
const createKey = async ({ name, key, role, limit }: NewKey) => {
  const activeKeys = await getKeyNames();

  if (activeKeys.includes(name)) {
    inquirerLogger("Duplicate Key!", `The key ID of ${name} already exists!`);
    return false;
  } else if (activeKeys.includes(key)) {
    inquirerLogger("Duplicate Key!", `The key value of ${key} already exists!`);
    return false;
  }

  const hash = createHash("sha256").update(key).digest("hex");

  await redis.hmset(
    `key:${hash}`,
    "name",
    name,
    "role",
    AuthRole[role],
    "limit",
    limit,
    "requests",
    0,
    "createdAt",
    Date.now()
  );

  return true;
};

const getKeys = async (): Promise<Record<string, Record<string, string>>> => {
  const keys = await redis.keys("key:*");

  const pipeline = redis.pipeline();

  for (const key of keys) {
    pipeline.hgetall(key);
  }

  const keyValues = await pipeline.exec();

  return Object.assign(
    {},
    ...keyValues!.map((key, index) => ({
      [keys[index].replace("key:", "")]: key[1],
    }))
  );
};

const getKeyNames = async () => Object.values(await getKeys()).map((key) => key.name);

const defaultKey = () =>
  (
    process.env.SUDO_USER ||
    process.env.C9_USER ||
    process.env.LOGNAME ||
    process.env.USER ||
    process.env.LNAME ||
    process.env.USERNAME ||
    randomUUID()
  )
    .trim()
    .toLowerCase() + Math.floor(Math.random() * 1000);

const keyManager = async () => {
  if (process.argv.includes("--nonInteractiveKeyCreation")) {
    const keyStatus = await createKey({
      name: "testKey",
      key: "testKey",
      role: "ADMIN",
      limit: 999,
    });

    if (!keyStatus) process.exit(0);

    inquirerLogger(
      "New Key!",
      "testKey with ID of testKey and role of ADMIN with weighted limit of 999 was just created non interactively."
    );

    process.exit(0);
  }

  const availableMethods = ["create"];

  if ((await getKeyNames()).length > 0) availableMethods.push("delete", "edit", "list");

  const { method } = await inquirer.prompt([
    {
      type: "select",
      name: "method",
      message: "API Key Action?",
      choices: availableMethods,
      default: "create",
    },
  ]);

  switch (method) {
    case "create":
      await createNewKey();
      break;

    case "delete":
      await deleteKey();
      break;

    case "list":
      await listKeys();
      break;

    case "edit":
      await editKey();
      break;
  }

  process.exit(0);
};

const createNewKey = async () => {
  const defaultKeyValue = defaultKey();
  const { key, name, role, limit } = await inquirer.prompt([
    {
      type: "input",
      name: "key",
      message: "API Key Value?",
      default: defaultKeyValue,
    },
    {
      type: "input",
      name: "name",
      message: "API Key Identifier (internal purposes)?",
      default: defaultKeyValue,
    },
    {
      type: "select",
      name: "role",
      message: "API Key Role?",
      choices: Object.keys(AuthRole),
      default: "ADMIN",
    },
    {
      type: "number",
      name: "limit",
      message: "Weighted request limit per minute?",
      default: 999,
    },
  ]);

  let keyCreated = await createKey({ key, name, role, limit });

  if (keyCreated)
    inquirerLogger(
      "New Key!",
      `${key} with ID of ${name} and role of ${role} with weighted limit of ${limit}.`
    );
};

const deleteKey = async () => {
  const { deletedKey } = await inquirer.prompt([
    {
      type: "select",
      name: "deletedKey",
      message: "Which API Key?",
      choices: await getKeyNames(),
    },
  ]);

  // @ts-expect-error false is passed as the message
  if (!(await inquirerConfirmation(false))) return;

  const activeKeys = await getKeys();

  for (const key in activeKeys) {
    let currentKey = activeKeys[key];

    if (currentKey.name === deletedKey) {
      // oxlint-disable-next-line no-await-in-loop
      await redis.del(`key:${key}`);
      inquirerLogger("Deleted Key!", `Key with ID of ${deletedKey} has been deleted (${key})`);
      return;
    }
  }
};

const listKeys = async () => {
  const activeKeys = await getKeys();

  const idToRole = Object.fromEntries(Object.entries(AuthRole).map(([key, value]) => [value, key]));

  for (const key in activeKeys) {
    let currentKey = activeKeys[key];
    inquirerLogger(
      `${currentKey.name}`,
      `with ${idToRole[currentKey.role]} role and weighted limit of ${
        currentKey.limit
      } and ${currentKey.requests} lifetime requests.`
    );
  }
};

const editKey = async () => {
  const { editedKey, field } = await inquirer.prompt([
    {
      type: "select",
      name: "editedKey",
      message: "Which API Key?",
      choices: await getKeyNames(),
    },
    {
      type: "select",
      name: "field",
      message: "Which Field?",
      choices: ["name", "role", "limit"],
    },
  ]);

  if (!(await inquirerConfirmation("Are you sure?"))) return;

  const activeKeys = await getKeys();

  let currentValue = "";
  let currentHash = "";
  for (const key in activeKeys) {
    if (activeKeys[key].name === editedKey) {
      currentValue = activeKeys[key][`${field}`];
      currentHash = key;
    }
  }

  const newValue = await inquirer.prompt([
    {
      type: "number",
      name: "newValue",
      message: `New ${field} value?`,
      default: currentValue,
    },
  ]);

  await redis.hset(`key:${currentHash}`, field, Object.values(newValue)[0]);
};

await keyManager();
