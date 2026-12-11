/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApplicationRoleConnectionMetadataType,
  type RESTPutAPIApplicationRoleConnectionMetadataJSONBody,
  RouteBases,
  Routes,
} from "discord-api-types/v10";
import { DISCORD_REQUEST_TIMEOUT } from "./discord-oauth.ts";
import { ROLE_CONNECTION_METADATA } from "@statsify/schemas";
import { config } from "@statsify/config";

const applicationId = await config("discordBot.applicationId");
const token = await config("discordBot.token");

const metadata: RESTPutAPIApplicationRoleConnectionMetadataJSONBody = ROLE_CONNECTION_METADATA.map(
  ({ key, name, description }) => ({
    key,
    name,
    description,
    type: ApplicationRoleConnectionMetadataType.IntegerGreaterThanOrEqual,
  })
);

const response = await fetch(
  `${RouteBases.api}${Routes.applicationRoleConnectionMetadata(applicationId)}`,
  {
    method: "PUT",
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(DISCORD_REQUEST_TIMEOUT),
  }
);

if (!response.ok) {
  console.error(`Registering failed with ${response.status}:`, await response.text());
  process.exit(1);
}

console.log("Registered:", await response.json());
