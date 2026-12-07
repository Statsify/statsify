/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { authed } from "../orpc.ts";

export const siteRouter = authed.site.router({
  player: {
    resolve: authed.site.player.resolve.handler(({ input, context }) =>
      context.siteService.resolve(input)
    ),
    page: authed.site.player.page.handler(({ input, context }) =>
      context.siteService.page(input.uuid)
    ),
    bingo: authed.site.player.bingo.handler(({ input, context }) =>
      context.siteService.bingo(input.uuid)
    ),
    game: authed.site.player.game.handler(({ input, context }) => context.siteService.game(input)),
    session: authed.site.player.session.handler(({ input, context }) =>
      context.siteService.session(input.uuid)
    ),
    sessionGame: authed.site.player.sessionGame.handler(({ input, context }) =>
      context.siteService.sessionGame(input)
    ),
    full: authed.site.player.full.handler(({ input, context }) =>
      context.siteService.full(input.uuid)
    ),
    refresh: authed.site.player.refresh.handler(({ input, context }) =>
      context.siteService.refresh(input.uuid, input.clientIp, input.auto)
    ),
    lookup: authed.site.player.lookup.handler(({ input, context }) =>
      context.siteService.lookup(input.name, input.clientIp)
    ),
  },
  guild: {
    page: authed.site.guild.page.handler(({ input, context }) =>
      context.siteService.guild(input.name)
    ),
    lookup: authed.site.guild.lookup.handler(({ input, context }) =>
      context.siteService.lookupGuild(input.name, input.clientIp)
    ),
  },
  search: {
    suggest: authed.site.search.suggest.handler(({ input, context }) =>
      context.siteService.suggest(input.query)
    ),
    guilds: authed.site.search.guilds.handler(({ input, context }) =>
      context.siteService.suggestGuilds(input.query)
    ),
    cards: authed.site.search.cards.handler(({ input, context }) =>
      context.siteService.cards(input.names)
    ),
  },
  leaderboard: {
    list: authed.site.leaderboard.list.handler(({ context }) =>
      context.siteService.leaderboardList()
    ),
    game: authed.site.leaderboard.game.handler(({ input, context }) =>
      context.siteService.leaderboardGame(input)
    ),
    page: authed.site.leaderboard.page.handler(({ input, context }) =>
      context.siteService.leaderboardPage(input)
    ),
  },
  home: {
    previews: authed.site.home.previews.handler(({ context }) =>
      context.siteService.homePreviews()
    ),
  },
  content: {
    glossary: authed.site.content.glossary.handler(({ context }) => context.siteService.glossary()),
    prestiges: authed.site.content.prestiges.handler(({ context }) =>
      context.siteService.prestiges()
    ),
    game: authed.site.content.game.handler(({ input, context }) =>
      context.siteService.gameContent(input)
    ),
  },
});
