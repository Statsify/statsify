/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { Config } from "./packages/config/src/index.ts";

export default {
  database: {
    mongoUri: "mongodb://statsify:statsify@localhost:27017/statsify?authSource=admin",
    redisUrl: "redis://:statsify@localhost:6379",
  },
  hypixelApi: {
    key: "",
    timeout: 5000,
  },
  api: {
    port: 3000,
    mediaRoot: "",
    ignoreAuth: false,
  },
  discordBot: {
    port: undefined,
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
    premiumRole: "",
    nitroBoosterRole: "",
    patreonRole: "",
    ironRole: "",
    goldRole: "",
    diamondRole: "",
    emeraldRole: "",
    netheriteRole: "",
    guild: "",
    publicKey: "",
    token: "",
    applicationId: "",
  },
  apiClient: {
    key: "",
    route: "http://localhost:3000",
  },
  verifyServer: {
    hostIp: "localhost",
  },
  linkedRoles: {
    clientSecret: "",
    redirectUri: "http://localhost:3000/linked-roles/callback",
    tokenKey: "",
  },
  sentry: {
    discordBotDsn: "",
    apiDsn: "",
    verifyServerDsn: "",
    supportBotDsn: "",
    apiTracesSampleRate: 1,
    discordBotTracesSampleRate: 1,
    supportBotTracesSampleRate: 1,
    verifyServerTracesSampleRate: 1,
    apiProfileSessionSampleRate: 1,
    discordBotProfileSessionSampleRate: 1,
  },
  environment: "dev",
} satisfies Config;
