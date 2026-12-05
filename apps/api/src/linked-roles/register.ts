/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApplicationRoleConnectionMetadataType } from "discord-api-types/v10";
import { ROLE_CONNECTION_METADATA } from "@statsify/schemas";
import { RestClient } from "tiny-discord";
import { config } from "@statsify/config";

const applicationId = await config("discordBot.applicationId");
const token = await config("discordBot.token");

const client = new RestClient({ token });

// Replaces every record, so a removed one drops out of servers' roles
const response = await client.put(
  `/applications/${applicationId}/role-connections/metadata`,
  ROLE_CONNECTION_METADATA.map(({ key, name, description }) => ({
    key,
    name,
    description,
    type: ApplicationRoleConnectionMetadataType.IntegerGreaterThanOrEqual,
  }))
);

if (response.status !== 200) {
  console.error(`Registering failed with ${response.status}:`, response.body.text);
  process.exit(1);
}

console.log("Registered:", response.body.json);
