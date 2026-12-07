/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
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
  site: {
    apiKey: "",
    publicUrl: "https://statsify.net",
    indexable: true,
    hypixelBudget: 15,
    turnstile: {
      siteKey: "",
      secretKey: "",
    },
    discordLogin: {
      clientId: "",
      clientSecret: "",
    },
    renderWorkers: 2,
  },
  sentry: {
    discordBotDsn: "",
    apiDsn: "",
    verifyServerDsn: "",
    supportBotDsn: "",
    siteDsn: "",
    siteTracesSampleRate: 0.1,
    tracesSampleRate: 1,
  },
  environment: "dev",
} satisfies Config;
