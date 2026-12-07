/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { auth } from "./auth.ts";
import { commands } from "./commands.ts";
import { guild } from "./guild.ts";
import { hypixelResources } from "./hypixel-resources.ts";
import { player } from "./player.ts";
import { session } from "./session.ts";
import { skin } from "./skin.ts";
import { user } from "./user.ts";
import { home } from "./home.ts";
import { site } from "./site/index.ts";

export const contract = {
  auth,
  commands,
  guild,
  hypixelResources,
  player,
  session,
  skin,
  user,
  home,
  site,
};

export { AuthRole, type AuthMeta, getAuthMeta } from "./auth.ts";
export type * from "./site/index.ts";
