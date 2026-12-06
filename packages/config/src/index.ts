/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

export interface Config {
  database: {
    /**
     * The MongoDB Uri used for the whole project
     * @example mongodb://localhost:27017
     */
    mongoUri: string;
    /**
     * The Redis Url used for leaderboards and api keys
     * @example redis://localhost:6379
     */
    redisUrl: string;
  };

  hypixelApi: {
    /**
     * The Hypixel API Key used for making requests to the Hypixel API
     */
    key: string;
    /**
     * How much time in milliseconds to wait before cancelling a Hypixel API request
     * @example 5000
     */
    timeout: number;
  };

  api: {
    /**
     * What port to run the Statsify API on
     */
    port: number;
    /**
     * What location to store things like badges
     * @example /tmp
     */
    mediaRoot: string;
    /**
     * Whether or not to ignore authentication for the Statsify API
     */
    ignoreAuth?: boolean;
  };

  discordBot: {
    /**
     * What port to run the Discord Bot on, this is only required if you want to run the Discord Bot in Interaction Url mode
     */
    port?: number;
    /**
     * Discord Bot Public Key
     */
    publicKey: string;
    /**
     * Discord Bot token
     */
    token: string;
    /**
     * Discord Bot Application Id
     */
    applicationId: string;
    /**
     * The guild id to post slash commands to in development mode
     */
    testingGuild: string;
  };

  supportBot: {
    /**
     * The channel id where the message with buttons to create tickets is sent
     */
    createTicketChannel: string;

    /**
     * The channel id where ticket logs are sent
     */
    ticketLogsChannel: string;

    /**
     * The category id where ticket channels are created
     */
    ticketCategory: string;

    /**
     * The channel id where the welcome messages are sent
     */
    welcomeChannel: string;

    /**
     * The channel id where unverified members are sent
     */
    unverifiedChannel: string;

    /**
     * The channel id for where to send the hypixel api status message
     */
    hypixelApiStatusChannel: string;

    /**
     * The channel id for premium logs
     */
    premiumLogsChannel: string;

    /**
     * The member role id
     */
    memberRole: string;

    /**
     * The premium role id
     */
    premiumRole: string;

    /**
     * The nitro booster role id
     */
    nitroBoosterRole: string;

    /**
     * The patreon role id
     */
    patreonRole: string;

    /**
     * The iron tier role id
     */
    ironRole: string;

    /**
     * The gold tier role id
     */
    goldRole: string;

    /**
     * The diamond tier role id
     */
    diamondRole: string;

    /**
     * The emerald tier role id
     */
    emeraldRole: string;

    /**
     * The netherite tier role id
     */
    netheriteRole: string;

    /**
     * The guild id where the support bot is located
     */
    guild: string;

    /**
     * Support Bot Public Key
     */
    publicKey: string;
    /**
     * Support Bot token
     */
    token: string;
    /**
     * Support Bot Application Id
     */
    applicationId: string;
  };

  apiClient: {
    /**
     * The api key used by the Discord Bot and Support Bot to connect to the Statsify API
     */
    key: string;
    /**
     * The route to use for the Statsify API
     * @example http://localhost:3000
     */
    route: string;
  };

  verifyServer: {
    /**
     * What ip to listen on for the verify server
     * @example localhost
     */
    hostIp: string;
  };

  sentry?: {
    /**
     * The Sentry Dsn used by the Discord Bot
     */
    discordBotDsn?: string;
    /**
     * The Sentry Dsn used by the Statsify API
     */
    apiDsn?: string;
    /**
     * The Sentry Dsn used by the Verify Server
     */
    verifyServerDsn?: string;

    /**
     * The Sentry Dsn used by the Support Bot
     */
    supportBotDsn?: string;

    /**
     * The share of Statsify API requests traced in Sentry
     * @default 1
     */
    apiTracesSampleRate?: number;

    /**
     * The share of Discord Bot interactions traced in Sentry
     * @default 1
     */
    discordBotTracesSampleRate?: number;

    /**
     * The share of Support Bot interactions and events traced in Sentry
     * @default 1
     */
    supportBotTracesSampleRate?: number;

    /**
     * The share of Verify Server logins traced in Sentry
     * @default 1
     */
    verifyServerTracesSampleRate?: number;

    /**
     * The share of Statsify API processes that profile their traced requests
     * @default 1
     */
    apiProfileSessionSampleRate?: number;

    /**
     * The share of Discord Bot processes that profile their traced interactions
     * @default 1
     */
    discordBotProfileSessionSampleRate?: number;
  };

  /**
   * The current environment the bot is running in
   * @example dev
   */
  environment: "dev" | "beta" | "prod";
}

type DeepFlatten<T> =
  {
    [K in keyof T]-?: (
      x: NonNullable<T[K]> extends infer V
        ? V extends object
          ? V extends readonly any[]
            ? Pick<T, K>
            : DeepFlatten<V> extends infer FV
              ? {
                  [P in keyof FV as `${Extract<K, string | number>}.${Extract<
                    P,
                    string | number
                  >}`]: FV[P];
                }
              : never
          : Pick<T, K>
        : never
    ) => void;
  } extends Record<keyof T, (y: infer O) => void>
    ? { [K in keyof O]: O[K] }
    : never;

type FlatConfig = DeepFlatten<Config>;

async function loadConfig(): Promise<{ default: Config }> {
  if (process.env.VITEST) {
    return {
      default: {
        database: { mongoUri: "", redisUrl: "" },
        hypixelApi: { key: "", timeout: 5000 },
        api: { port: 3000, mediaRoot: "" },
        discordBot: {
          publicKey: "",
          token: "",
          applicationId: "",
          testingGuild: "",
        },
        supportBot: {
          createTicketChannel: "",
          ticketLogsChannel: "",
          ticketCategory: "",
          welcomeChannel: "",
          unverifiedChannel: "",
          hypixelApiStatusChannel: "",
          premiumLogsChannel: "",
          memberRole: "",
          nitroBoosterRole: "",
          premiumRole: "",
          patreonRole: "",
          netheriteRole: "",
          emeraldRole: "",
          diamondRole: "",
          goldRole: "",
          ironRole: "",
          guild: "",
          publicKey: "",
          token: "",
          applicationId: "",
        },
        apiClient: { key: "", route: "" },
        verifyServer: { hostIp: "" },
        environment: "dev",
      },
    };
  }

  for (const file of ["config.json", "config.ts", "../../config.json", "../../config.ts"]) {
    const path = resolve(process.cwd(), file);

    if (existsSync(path)) {
      return import(pathToFileURL(path).href);
    }
  }

  throw new Error("No config file detected!");
}

let cfg: Config;

export interface ConfigOptions<T extends keyof FlatConfig> {
  required?: boolean;
  default?: FlatConfig[T];
}

export const config = async <T extends keyof FlatConfig>(
  key: T,
  { required = true, default: defaultValue }: ConfigOptions<T> = {}
): Promise<FlatConfig[T]> => {
  // Don't load the config while testing
  if (process.env.VITEST) return defaultValue as FlatConfig[T];
  if (!cfg) cfg = await loadConfig().then((c) => c.default);

  const raw = (key as string).split(".").reduce((a: any, b) => a?.[b], cfg);
  const value = raw === "" || raw === null ? undefined : raw;

  if (value === undefined) {
    if (defaultValue !== undefined) return defaultValue;

    if (required)
      throw new Error(
        `Missing required environment variable: ${key as string} | Add ${
          key as string
        } to your config`
      );
  }

  return value;
};
