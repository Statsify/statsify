/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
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
};

export { AuthRole, type AuthMeta, getAuthMeta } from "./auth.ts";
export {
  type ArmorInput,
  type ArmorPieceInput,
  KART_CAMERA,
  type KartRenderInput,
  SMASH_CAMERA,
  type SkinRenderOptions,
  type Skull,
  type SmashRenderInput,
  WARLORDS_CAMERA,
  type WarlordsMountId,
  type WarlordsRenderInput,
  type WarlordsTeam,
} from "./skin.ts";
