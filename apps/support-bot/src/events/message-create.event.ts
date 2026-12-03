/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { AbstractEventListener, ApiService, MemberService } from "@statsify/discord";
import { CacheLevel } from "@statsify/api-client";
import {
  GatewayDispatchEvents,
  GatewayMessageCreateDispatchData,
} from "discord-api-types/v10";
import { setRequestAttributes } from "@statsify/logger";
import { Service } from "typedi";
import { config } from "@statsify/util";

const GUILD_ID = await config("supportBot.guild");
const MEMBER_ROLE = await config("supportBot.memberRole");

@Service()
export class MessageCreateEventListener extends AbstractEventListener<GatewayDispatchEvents.MessageCreate> {
  event = GatewayDispatchEvents.MessageCreate as const;
  readonly #cache = new Set<string>();

  readonly #apiService: ApiService;
  readonly #memberService: MemberService;

  constructor(
    apiService: ApiService,
    memberService: MemberService
  ) {
    super();
    this.#apiService = apiService;
    this.#memberService = memberService;

    setInterval(() => this.#cache.clear(), 30 * 60 * 1000);
  }

  async onEvent(data: GatewayMessageCreateDispatchData): Promise<void> {
    if (data.author.bot || data.guild_id !== GUILD_ID) return;
    if (!data.member?.roles.includes(MEMBER_ROLE)) return;

    const userId = data.author.id;

    if (this.#cache.has(userId)) return;

    const user = await this.#apiService.getUser(userId);

    if (!user?.uuid) {
      await this.#memberService.removeRole(GUILD_ID, userId, MEMBER_ROLE);
      return;
    }

    const player = await this.#apiService
      .getCachedPlayer(user.uuid, CacheLevel.CACHE_ONLY)
      .catch(() => null);

    if (!player) {
      setRequestAttributes({
        "statsify.outcome": "error",
        "statsify.user.uuid": user.uuid,
        "error.message": "Could not get the verified user's player",
      });
      return;
    }

    if (data.member.nick !== player.username) {
      await this.#memberService
        .changeNickname(GUILD_ID, userId, player.username)
        .catch(() => null);
    }

    this.#cache.add(userId);
  }
}
