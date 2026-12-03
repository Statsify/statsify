/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ApiExcludeController } from "@nestjs/swagger";
import { Auth, AuthRole } from "#auth";
import { Controller } from "@nestjs/common";
import { Implement, implement } from "@orpc/nest";
import { SiteService } from "./site.service.js";
import { contract } from "@statsify/contract";

// The site has its own budget for refreshes and lookups.
const SITE_ONLY = { role: AuthRole.SITE, siteUnlimited: true };

@Controller("/rpc")
@ApiExcludeController()
export class SiteController {
  readonly #siteService: SiteService;

  constructor(siteService: SiteService) {
    this.#siteService = siteService;
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.resolve)
  resolvePlayer() {
    return implement(contract.player.resolve).handler(({ input }) =>
      this.#siteService.resolve(input)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.page)
  playerPage() {
    return implement(contract.player.page).handler(({ input }) =>
      this.#siteService.page(input.uuid)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.bingo)
  playerBingo() {
    return implement(contract.player.bingo).handler(({ input }) =>
      this.#siteService.bingo(input.uuid)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.game)
  playerGame() {
    return implement(contract.player.game).handler(({ input }) => this.#siteService.game(input));
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.session)
  public playerSession() {
    return implement(contract.player.session).handler(({ input }) =>
      this.siteService.session(input.uuid)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.sessionGame)
  public playerSessionGame() {
    return implement(contract.player.sessionGame).handler(({ input }) =>
      this.siteService.sessionGame(input)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.player.full)
  playerDocument() {
    return implement(contract.player.full).handler(({ input }) =>
      this.#siteService.full(input.uuid)
    );
  }

  @Auth({ ...SITE_ONLY, weight: 2 })
  @Implement(contract.player.refresh)
  refreshPlayer() {
    return implement(contract.player.refresh).handler(({ input }) =>
      this.#siteService.refresh(input.uuid, input.clientIp, input.auto)
    );
  }

  @Auth({ ...SITE_ONLY, weight: 2 })
  @Implement(contract.player.lookup)
  lookupPlayer() {
    return implement(contract.player.lookup).handler(({ input }) =>
      this.#siteService.lookup(input.name, input.clientIp)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.guild.page)
  public guildPage() {
    return implement(contract.guild.page).handler(({ input }) =>
      this.siteService.guild(input.name)
    );
  }

  @Auth({ ...SITE_ONLY, weight: 2 })
  @Implement(contract.guild.lookup)
  public lookupGuild() {
    return implement(contract.guild.lookup).handler(({ input }) =>
      this.siteService.lookupGuild(input.name, input.clientIp)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.search.suggest)
  suggest() {
    return implement(contract.search.suggest).handler(({ input }) =>
      this.#siteService.suggest(input.query)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.search.guilds)
  public suggestGuilds() {
    return implement(contract.search.guilds).handler(({ input }) =>
      this.siteService.suggestGuilds(input.query)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.search.cards)
  cards() {
    return implement(contract.search.cards).handler(({ input }) =>
      this.#siteService.cards(input.names)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.leaderboard.list)
  leaderboardList() {
    return implement(contract.leaderboard.list).handler(() => this.#siteService.leaderboardList());
  }

  @Auth(SITE_ONLY)
  @Implement(contract.leaderboard.game)
  leaderboardGame() {
    return implement(contract.leaderboard.game).handler(({ input }) =>
      this.#siteService.leaderboardGame(input)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.leaderboard.page)
  leaderboardPage() {
    return implement(contract.leaderboard.page).handler(({ input }) =>
      this.#siteService.leaderboardPage(input)
    );
  }

  @Auth(SITE_ONLY)
  @Implement(contract.home.previews)
  homePreviews() {
    return implement(contract.home.previews).handler(() => this.#siteService.homePreviews());
  }

  @Auth(SITE_ONLY)
  @Implement(contract.content.glossary)
  glossary() {
    return implement(contract.content.glossary).handler(() => this.#siteService.glossary());
  }

  @Auth(SITE_ONLY)
  @Implement(contract.content.prestiges)
  prestiges() {
    return implement(contract.content.prestiges).handler(() => this.#siteService.prestiges());
  }

  @Auth(SITE_ONLY)
  @Implement(contract.content.game)
  gameContent() {
    return implement(contract.content.game).handler(({ input }) =>
      this.#siteService.gameContent(input)
    );
  }
}
