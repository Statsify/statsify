/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import * as Sentry from "@sentry/node";
import {
  CacheLevel,
  GuildNotFoundException,
  GuildQuery,
  LeaderboardQuery,
  PlayerNotFoundException,
} from "@statsify/api-client";
import {
  Guild,
  type LeaderboardEnabledMetadata,
  Player,
  createHistoricalPlayer,
  deserialize,
  getLeaderboardField,
} from "@statsify/schemas";
import {
  HOME_PREVIEWS,
  arcadePreview,
  bedwarsPreview,
  duelsPreview,
  guildPreview,
  previewIdentity,
  skywarsPreview,
} from "./home-previews.js";
import { GuildService } from "#guild";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { InjectRedis } from "#redis";
import { SessionService, getSessionStart } from "#session";
import { HypixelUnavailableError } from "#hypixel";
import {
  Injectable,
  InternalServerErrorException,
  type OnApplicationBootstrap,
} from "@nestjs/common";
import type {
  BingoPlayer,
  GameContent,
  GameContentInput,
  GameInput,
  GameStatsPage,
  Glossary,
  GuildPage,
  GuildPreview,
  GuildSuggestion,
  HomePreviews,
  LeaderboardGame,
  LeaderboardGameInput,
  LeaderboardGroup,
  LeaderboardPage,
  LeaderboardPageInput,
  GuildDocument,
  PlayerFull,
  PlayerIdentity,
  PlayerPage,
  PrestigeSheet,
  ResolveInput,
  ResultCard,
  SessionGameInput,
  SessionPage,
  Suggestion,
} from "@statsify/contract";
import {
  AUTO_UPDATE_AGE_MS,
  type AutoUpdate,
} from "@statsify/contract/refresh";
import { ORPCError } from "@orpc/nest";
import { buildGuildPage } from "./guild-page.js";
import { freshness } from "./cooldown.js";
import { spaceJoinedNames } from "./names.js";
import { buildGlossary, buildPrestigeSheet } from "./content.js";
import {
  LEADERBOARD_GROUPS,
  buildLeaderboardGroups,
  catalogGlossary,
  leaderboardColumn,
  leaderboardGame,
  leaderboardIndex,
} from "./leaderboards.js";
import {
  type PlayerGuild,
  buildPlayerPage,
  gameNav,
  gamePanels,
  sessionOverview,
} from "./player-page.js";
import {
  GAME_PAGES,
  boardGamePage,
  buildGameContent,
  buildStatsPage,
  findGamePage,
  pageModes,
  pagePeriods,
  pageSubmodes,
} from "./game-pages/index.js";
import {
  PlayerLeaderboardService,
  PlayerSearchService,
  PlayerService,
} from "#player";
import { Redis } from "ioredis";
import { SkinService } from "#skin";
import {
  config,
  flatten,
  isUuid,
  normalizeUuid,
  removeFormatting,
} from "@statsify/util";
import { isIPv6 } from "node:net";
import type { ReturnModelType } from "@typegoose/typegoose";

type PlayerModel = ReturnModelType<typeof Player>;
type GuildModel = ReturnModelType<typeof Guild>;

const HOME_PREVIEWS_KEY = "site:home:previews";
const HOME_PREVIEWS_TTL_SECONDS = 60;
const HOME_PREVIEWS_RETRY_SECONDS = 5;

// A name missing from Mongo alone must stay eligible for a lookup.
const MISS_TTL_SECONDS = 15 * 60;

const DEFAULT_HYPIXEL_BUDGET = 15;
const BUDGET_WINDOW_SECONDS = 5 * 60;
const BUDGET_KEY = "site:hypixel:budget";
const REFUND_BUDGET = `
  if redis.call("PEXPIRETIME", KEYS[1]) == tonumber(ARGV[1]) then
    redis.call("DECRBY", KEYS[1], ARGV[2])
  end
`;

// Multiple visitors can share an address at a school or on a mobile network.
const IP_LIMIT = 10;
const IP_WINDOW_SECONDS = BUDGET_WINDOW_SECONDS;

const IDENTITY_FIELDS = { uuid: true, username: true, expiresAt: true };
const GUILD_FIELDS = {
  id: true,
  name: true,
  tag: true,
  tagFormatted: true,
  "members.uuid": true,
  "members.questParticipation": true,
  "members.daily": true,
  "members.weekly": true,
};
const CARD_FIELDS = {
  uuid: true,
  username: true,
  usernameToLower: true,
  displayName: true,
  rank: true,
  guildId: true,
  "stats.general.achievementPoints": true,
  "stats.general.karma": true,
  "stats.quests.total": true,
};

const missKey = (nameLower: string) => `site:miss:${nameLower}`;
const pageKey = (keys: string[], key: string) =>
  keys.find((known) => known.toLowerCase() === key.toLowerCase());

// Group IPv6 addresses by /64 so one connection cannot rotate addresses.
export function rateLimitAddress(clientIp: string): string {
  const ip = clientIp.split("%")[0];
  if (!isIPv6(ip)) return ip;

  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];

  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = Array.from(
    { length: 8 - left.length - right.length },
    () => "0",
  );
  const groups = tail === undefined ? left : [...left, ...zeros, ...right];

  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}

const notFound = (message = "Player not found") =>
  new ORPCError("NOT_FOUND", { message });

function resolveGamePage(input: GameInput, session = false) {
  const layout = findGamePage(input.game);
  if (!layout) throw notFound("Game not found");

  const modes = pageModes(layout, session).map(({ key }) => key);
  const mode = input.mode === undefined ? modes[0] : pageKey(modes, input.mode);
  if (mode === undefined) throw notFound("Mode not found");

  // A mode without submodes has no second page to ask for.
  const submodes = pageSubmodes(layout, mode) ?? [];
  const submode =
    input.submode === undefined ? undefined : pageKey(submodes, input.submode);
  if (input.submode !== undefined && submode === undefined)
    throw notFound("Mode not found");

  // A period can belong to the game without belonging to this mode.
  const periods = layout.periods?.(mode) ?? [];
  const asked =
    input.period === undefined
      ? undefined
      : pageKey(pagePeriods(layout), input.period);
  if (input.period !== undefined && asked === undefined)
    throw notFound("Period not found");
  const period =
    asked !== undefined && periods.includes(asked) ? asked : undefined;

  return { layout, mode, submode, period };
}

const hypixelUnavailable = (cause?: HypixelUnavailableError) =>
  new ORPCError("SERVICE_UNAVAILABLE", {
    message: "Hypixel didn't answer, try again shortly",
    cause,
  });

const tooManyRequests = (retryAfter: number) =>
  new ORPCError("TOO_MANY_REQUESTS", {
    message: "Too many Hypixel lookups right now, try again shortly",
    data: { retryAfter },
  });

const LEADERBOARD_LIST = buildLeaderboardGroups();
const GLOSSARY = buildGlossary(LEADERBOARD_LIST);
const PRESTIGE_SHEET = buildPrestigeSheet();
/* oxlint-disable-next-line statsify-style/no-process-state --
 * a lookup built once from code, like the list above */
const GAME_CONTENT = new Map<string, GameContent>(
  GAME_PAGES.map((entry) => [entry.game.key, buildGameContent(entry)]),
);

@Injectable()
export class SiteService implements OnApplicationBootstrap {
  private readonly hypixelBudget = config("site.hypixelBudget", {
    required: false,
    default: DEFAULT_HYPIXEL_BUDGET,
  });

  public constructor(
    private readonly playerService: PlayerService,
    private readonly playerLeaderboardService: PlayerLeaderboardService,
    private readonly playerSearchService: PlayerSearchService,
    private readonly guildService: GuildService,
    private readonly sessionService: SessionService,
    private readonly skinService: SkinService,
    @InjectModel(Player) private readonly playerModel: PlayerModel,
    @InjectModel(Guild) private readonly guildModel: GuildModel,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  public onApplicationBootstrap() {
    this.homePreviews().catch((error) => Sentry.captureException(error));
  }

  public async resolve(input: ResolveInput): Promise<PlayerIdentity> {
    if ("uuid" in input) {
      const player = await this.findIdentity("uuid", normalizeUuid(input.uuid));
      if (!player) throw notFound();
      return player;
    }

    const nameLower = input.name.toLowerCase();
    if (await this.redis.exists(missKey(nameLower))) throw notFound();

    const player = await this.findIdentity("usernameToLower", nameLower);

    if (!player) throw notFound();
    return player;
  }

  public async page(uuid: string): Promise<PlayerPage> {
    const player = await this.playerService.getStored(uuid);
    if (!player) throw notFound();
    return this.toPage(player, this.findGuild(player.guildId));
  }

  public async full(uuid: string): Promise<PlayerFull> {
    const player = await this.playerService.getStored(uuid);
    if (!player) throw notFound();

    const document = await this.findGuild(player.guildId);
    const guild: GuildDocument | null = document && { ...document };

    return { player: { ...player }, guild };
  }

  public async refresh(
    uuid: string,
    clientIp: string,
    auto?: AutoUpdate,
  ): Promise<PlayerPage> {
    const tag = normalizeUuid(uuid);
    const cached = await this.playerService.getStored(tag);
    if (!cached) throw notFound();

    // The stored player can be newer than the page that asked to refresh it.
    const upToDate =
      Date.now() < cached.expiresAt ||
      (auto === "stale" &&
        Date.now() - freshness(cached).updatedAt < AUTO_UPDATE_AGE_MS);
    if (upToDate) return this.toPage(cached, this.findGuild(cached.guildId));

    const budgetExpiresAt = await this.consumeBudget(clientIp, {
      auto: auto !== undefined,
      calls: 2,
    });
    const [player] = await Promise.all([
      this.playerService.get(tag, CacheLevel.CACHE),
      this.refreshSkin(tag),
    ]);

    // PlayerService can return the expired snapshot when Hypixel fails.
    if (!player || player.expiresAt <= Date.now()) {
      await this.refundBudget(budgetExpiresAt);
      throw hypixelUnavailable();
    }

    return this.toPage(
      player,
      this.fetchPlayerGuild(tag, budgetExpiresAt, player.guildId),
    );
  }

  public async lookup(name: string, clientIp: string): Promise<PlayerIdentity> {
    const byUuid = isUuid(name);
    const tag = byUuid ? normalizeUuid(name) : name;
    const key = tag.toLowerCase();
    const known = await this.findIdentity(
      byUuid ? "uuid" : "usernameToLower",
      key,
    );

    if (known) {
      await this.redis.del(missKey(key));
      return known;
    }

    if ((await this.redis.get(missKey(key))) === "absent") throw notFound();

    const uuid = byUuid ? tag : await this.accountUuid(tag);

    if (!uuid) {
      await this.rememberMiss(key);
      throw notFound();
    }

    const budgetExpiresAt = await this.consumeBudget(clientIp, { calls: 2 });

    let player: Player | null;

    try {
      [player] = await Promise.all([
        this.playerService.get(uuid, CacheLevel.CACHE, undefined, {
          throwOnHypixelError: true,
        }),
        this.refreshSkin(uuid),
      ]);
    } catch (error) {
      if (error instanceof HypixelUnavailableError) {
        await this.refundBudget(budgetExpiresAt);
        throw hypixelUnavailable();
      }

      throw error;
    }

    if (!player) {
      await this.rememberMiss(key);
      await this.refundBudget(budgetExpiresAt);
      throw notFound();
    }

    await this.fetchPlayerGuild(uuid, budgetExpiresAt);
    await this.redis.del(missKey(key));

    return {
      uuid: player.uuid,
      username: player.username,
      updatedAt: freshness(player).updatedAt,
    };
  }

  public async lookupGuild(
    name: string,
    clientIp: string,
  ): Promise<{ name: string }> {
    const known = await this.guildService.getStored(name, GuildQuery.NAME, {
      name: true,
    });

    if (known) return { name: known.name };

    await this.consumeBudget(clientIp);

    const guild = await this.requestGuild(name, GuildQuery.NAME);
    if (!guild) throw notFound("Guild not found");
    return { name: guild.name };
  }

  // Hypixel's username lookup is deprecated.
  private async accountUuid(name: string): Promise<string | null> {
    try {
      return await this.playerService.getUuid(name);
    } catch (error) {
      if (error instanceof PlayerNotFoundException) return null;
      throw hypixelUnavailable();
    }
  }

  public async suggest(query: string): Promise<Suggestion[]> {
    if (!query) return [];
    const names = await this.playerSearchService.get(query);
    if (names.length === 0) return [];

    const displayNames = await this.playerService.getDisplayNames(names);
    return names.map((name) => ({
      name,
      displayName: displayNames.get(name.toLowerCase()) ?? null,
    }));
  }

  // The index range keeps the prefix literal and stops at the result limit.
  public async suggestGuilds(query: string): Promise<GuildSuggestion[]> {
    if (!query) return [];
    const prefix = query.toLowerCase();

    return this.guildModel
      .find({ nameToLower: { $gte: prefix, $lt: `${prefix}\uffff` } })
      .sort({ nameToLower: 1 })
      .limit(25)
      .select({ _id: false, name: true, nameFormatted: true })
      .lean()
      .exec();
  }

  public async cards(names: string[]): Promise<ResultCard[]> {
    const namesLower = [...new Set(names.map((name) => name.toLowerCase()))];

    const documents: Player[] = await this.playerModel
      .find({ usernameToLower: { $in: namesLower } })
      .select(CARD_FIELDS)
      .lean()
      .exec();

    const players = documents.map((document) =>
      deserialize(Player, flatten(document)),
    );

    const guildIds = [
      ...new Set(players.map((player) => player.guildId).filter(Boolean)),
    ];

    const guilds: Pick<Guild, "id" | "tagFormatted">[] =
      guildIds.length > 0
        ? await this.guildModel
            .find({ id: { $in: guildIds } })
            .select({ id: true, tagFormatted: true })
            .lean()
            .exec()
        : [];

    const tags = new Map(guilds.map((guild) => [guild.id, guild.tagFormatted]));
    const playersByName = new Map(
      players.map((player) => [player.usernameToLower, player]),
    );

    const cards: ResultCard[] = [];

    for (const name of namesLower) {
      const player = playersByName.get(name);
      if (!player) continue;

      cards.push({
        uuid: player.uuid,
        username: player.username,
        displayName: player.displayName,
        rank: player.rank,
        guildTag: (player.guildId && tags.get(player.guildId)) || null,
        achievementPoints: player.stats.general.achievementPoints,
        quests: player.stats.quests.total,
        karma: player.stats.general.karma,
      });
    }

    return cards;
  }

  public async bingo(uuid: string): Promise<BingoPlayer> {
    const player = await this.playerService.getStored(uuid);
    if (!player) throw notFound();

    const { easy, hard } = player.stats.general.bingo;

    return {
      uuid: player.uuid,
      username: player.username,
      displayName: player.displayName,
      bingo: {
        easy: {
          casual: { ...easy.casual },
          pvp: { ...easy.pvp },
          classic: { ...easy.classic },
        },
        hard: {
          casual: { ...hard.casual },
          pvp: { ...hard.pvp },
          classic: { ...hard.classic },
        },
      },
      ...freshness(player),
    };
  }

  public async game(input: GameInput): Promise<GameStatsPage> {
    const { layout, mode, submode, period } = resolveGamePage(input);
    const player = await this.playerService.getStored(input.uuid);
    if (!player) throw notFound();

    return {
      ...buildStatsPage(player, layout, mode, submode, period),
      games: gameNav(player.stats),
    };
  }

  public async session(uuid: string): Promise<SessionPage> {
    const { player, gains, start } = await this.loadSession(uuid);
    return {
      uuid: player.uuid,
      username: player.username,
      displayName: player.displayName,
      start,
      overview: sessionOverview(gains),
      games: gamePanels(gains.stats, true),
      ...freshness(player),
    };
  }

  public async sessionGame(input: SessionGameInput): Promise<GameStatsPage> {
    const { layout, mode, submode } = resolveGamePage(input, true);
    const { player, gains, start } = await this.loadSession(input.uuid);

    return {
      ...buildStatsPage(gains, layout, mode, submode, undefined, {
        session: true,
      }),
      games: gameNav(gains.stats, true),
      session: { start },
      // The gains' expiresAt is also a difference.
      ...freshness(player),
    };
  }

  private async loadSession(
    uuid: string,
  ): Promise<{ player: Player; gains: Player; start: number }> {
    const [player, started] = await Promise.all([
      this.playerService.getStored(uuid),
      this.sessionService.getStored(uuid),
    ]);
    if (!player) throw notFound();

    const start = getSessionStart(started?.sessionReset);
    if (!started || start === undefined) throw notFound("Session not found");

    return { player, gains: createHistoricalPlayer(started, player), start };
  }

  public async guild(name: string): Promise<GuildPage> {
    const guild = await this.guildService.getStored(name, GuildQuery.NAME);
    if (!guild) throw notFound("Guild not found");
    return buildGuildPage(guild);
  }

  public gameContent({ game }: GameContentInput): GameContent {
    const content = GAME_CONTENT.get(game);
    if (!content) throw notFound("Game not found");
    return content;
  }

  public async homePreviews(): Promise<HomePreviews> {
    const cached = await this.redis.get(HOME_PREVIEWS_KEY);
    if (cached) return JSON.parse(cached) as HomePreviews;

    const previews = await this.buildHomePreviews();
    const complete = [
      ...Object.values(previews.players),
      previews.guild,
      previews.leaderboard,
    ].every(Boolean);
    const ttl = complete
      ? HOME_PREVIEWS_TTL_SECONDS
      : HOME_PREVIEWS_RETRY_SECONDS;
    await this.redis.set(
      HOME_PREVIEWS_KEY,
      JSON.stringify(previews),
      "EX",
      ttl,
    );

    return previews;
  }

  private async buildHomePreviews(): Promise<HomePreviews> {
    const [bedwars, skywars, duels, arcade, session, guild, leaderboard] =
      await Promise.all([
        this.preview(HOME_PREVIEWS.bedwars, bedwarsPreview),
        this.preview(HOME_PREVIEWS.skywars, skywarsPreview),
        this.preview(HOME_PREVIEWS.duels, duelsPreview),
        this.preview(HOME_PREVIEWS.arcade, arcadePreview),
        this.preview(HOME_PREVIEWS.session, previewIdentity),
        this.attempt(() => this.guildPreview(HOME_PREVIEWS.guildMember)),
        this.attempt(() =>
          this.leaderboardPage({
            field: HOME_PREVIEWS.leaderboard,
            page: 0,
            size: 3,
          }),
        ),
      ]);

    return {
      players: { bedwars, skywars, duels, arcade, session },
      guild,
      leaderboard,
    };
  }

  public leaderboardList(): LeaderboardGroup[] {
    return LEADERBOARD_LIST;
  }

  public glossary(): Glossary {
    return GLOSSARY;
  }

  public prestiges(): PrestigeSheet {
    return PRESTIGE_SHEET;
  }

  public leaderboardGame({ key }: LeaderboardGameInput): LeaderboardGame {
    const group = this.leaderboardList().find((group) => group.key === key);
    if (!group) throw notFound("Leaderboard not found");
    return leaderboardGame(group);
  }

  public async leaderboardPage(
    input: LeaderboardPageInput,
  ): Promise<LeaderboardPage> {
    const metadata = this.leaderboardMetadata(input.field);

    const leaderboard = await (
      input.around
        ? this.playerLeaderboardService.getLeaderboard(
            Player,
            input.field,
            input.around,
            LeaderboardQuery.INPUT,
            input.size,
          )
        : this.playerLeaderboardService.getLeaderboard(
            Player,
            input.field,
            input.page,
            LeaderboardQuery.PAGE,
            input.size,
          )
    ).catch((error: unknown) => {
      if (error instanceof PlayerNotFoundException)
        throw notFound("Player is not on this leaderboard");
      throw error;
    });

    const rows: LeaderboardPage["rows"] = [];

    for (const {
      id,
      username,
      fields,
      name,
      position,
      highlight,
    } of leaderboard.data) {
      if (username === undefined) continue;
      rows.push({
        uuid: id,
        username,
        position,
        name,
        highlight,
        values: fields,
      });
    }

    // `fields` holds the columns' names, the board's own first unless it's
    // hidden.
    const columnFields = [
      ...(metadata.hidden ? [] : [input.field]),
      ...leaderboard.additionalFields,
    ];
    if (columnFields.length !== leaderboard.fields.length)
      throw new Error(`Column count mismatch on ${input.field}`);
    const columns = columnFields.map((field, i) =>
      leaderboardColumn(field, leaderboard.fields[i] ?? ""),
    );
    const index = leaderboardIndex(input.field);

    return {
      field: input.field,
      formatted: spaceJoinedNames(metadata.name),
      game: LEADERBOARD_GROUPS[input.field.split(".")[1]]?.game ?? null,
      glossary: catalogGlossary(input.field),
      columns,
      page: leaderboard.page,
      pages: leaderboard.pages,
      rows,
      gamePage: boardGamePage(input.field),
      index: index && {
        ...index,
        name: removeFormatting(
          this.leaderboardList().find(({ key }) => key === index.key)!
            .formatted,
        ),
      },
    };
  }

  private leaderboardMetadata(field: string): LeaderboardEnabledMetadata {
    try {
      return getLeaderboardField(Player, field);
    } catch {
      throw notFound("Leaderboard not found");
    }
  }

  private async findIdentity(
    field: "uuid" | "usernameToLower",
    value: string,
  ): Promise<PlayerIdentity | null> {
    const player: Pick<Player, "uuid" | "username" | "expiresAt"> | null =
      await this.playerModel
        .findOne()
        .where(field)
        .equals(value)
        .select(IDENTITY_FIELDS)
        .lean()
        .exec();

    return (
      player && {
        uuid: player.uuid,
        username: player.username,
        updatedAt: freshness(player).updatedAt,
      }
    );
  }

  private async toPage(
    player: Player,
    playerGuild: Promise<PlayerGuild | null>,
  ): Promise<PlayerPage> {
    const [guild, start] = await Promise.all([
      playerGuild,
      this.sessionService.getStoredStart(player.uuid),
    ]);

    return {
      ...buildPlayerPage(player, guild),
      session: start === undefined ? null : { start },
    };
  }

  private async findGuild(
    guildId: string | undefined,
  ): Promise<PlayerGuild | null> {
    return guildId
      ? this.guildService.getStored(guildId, GuildQuery.ID, GUILD_FIELDS)
      : null;
  }

  // The player save must finish before the guild can update its guild ID.
  private async fetchPlayerGuild(
    uuid: string,
    budgetExpiresAt: number,
    storedGuildId?: string,
  ): Promise<PlayerGuild | null> {
    try {
      const guild = await this.requestGuild(uuid, GuildQuery.PLAYER);
      if (guild?.cached) await this.refundBudget(budgetExpiresAt);
      return guild;
    } catch (error) {
      if (
        error instanceof ORPCError &&
        error.cause instanceof HypixelUnavailableError
      ) {
        return this.findGuild(storedGuildId);
      }
      throw error;
    }
  }

  private async requestGuild(
    tag: string,
    type: GuildQuery,
  ): Promise<Guild | null> {
    try {
      return await this.guildService.get(tag, type, CacheLevel.CACHE, {
        storedNamesOnly: true,
        throwOnHypixelError: true,
      });
    } catch (error) {
      if (error instanceof GuildNotFoundException) return null;
      if (error instanceof HypixelUnavailableError)
        throw hypixelUnavailable(error);
      throw error;
    }
  }

  private preview<T>(
    uuid: string,
    build: (player: Player) => T,
  ): Promise<T | null> {
    return this.attempt(async () => {
      const player = await this.playerService.getStored(uuid);
      if (!player) throw new Error(`Home preview player ${uuid} is not stored`);
      return build(player);
    });
  }

  private async guildPreview(memberUuid: string): Promise<GuildPreview | null> {
    const member = await this.playerService.getStored(memberUuid, {
      guildId: true,
    });
    if (!member?.guildId) return null;

    const guild = await this.guildService.getStored(
      member.guildId,
      GuildQuery.ID,
    );
    return guild && guildPreview(guild, memberUuid);
  }

  private async attempt<T>(load: () => Promise<T | null>): Promise<T | null> {
    try {
      return await load();
    } catch (error) {
      Sentry.captureException(error);
      return null;
    }
  }

  private rememberMiss(nameLower: string) {
    return this.redis.set(missKey(nameLower), "absent", "EX", MISS_TTL_SECONDS);
  }

  // Skin refreshes must run within the same budget as player refreshes.
  private async refreshSkin(uuid: string): Promise<void> {
    await this.skinService.getSkin(uuid).catch(() => undefined);
  }

  private async consumeBudget(
    clientIp: string,
    { auto = false, calls = 1 } = {},
  ): Promise<number> {
    const key = `site:ip:${rateLimitAddress(clientIp)}`;
    const [attempts, ipTtl] = await hitWindow(
      this.redis,
      key,
      IP_WINDOW_SECONDS,
    );
    if (attempts > IP_LIMIT) throw tooManyRequests(ipTtl);

    const budget = (await this.hypixelBudget) ?? DEFAULT_HYPIXEL_BUDGET;
    // Automatic updates leave a third of the budget for clicks and new names.
    const limit = auto ? Math.floor((budget * 2) / 3) : budget;
    const [spent, budgetTtl, budgetExpiresAt] = await hitWindow(
      this.redis,
      BUDGET_KEY,
      BUDGET_WINDOW_SECONDS,
      calls,
    );

    if (budgetExpiresAt <= 0) throw new InternalServerErrorException();
    if (spent > limit) {
      await this.refundBudget(budgetExpiresAt, calls);
      throw tooManyRequests(budgetTtl);
    }

    return budgetExpiresAt;
  }

  private async refundBudget(
    budgetExpiresAt: number,
    calls = 1,
  ): Promise<void> {
    await this.redis.eval(REFUND_BUDGET, 1, BUDGET_KEY, budgetExpiresAt, calls);
  }
}

// Creating the counter and setting its expiry must be atomic.
export async function hitWindow(
  redis: Redis,
  key: string,
  windowSeconds: number,
  by = 1,
): Promise<[count: number, ttl: number, expiresAt: number]> {
  const results = await redis
    .multi()
    .set(key, 0, "EX", windowSeconds, "NX")
    .incrby(key, by)
    .ttl(key)
    .pexpiretime(key)
    .exec();
  if (!results || results.some(([error]) => error))
    throw new InternalServerErrorException();
  return [Number(results[1][1]), Number(results[2][1]), Number(results[3][1])];
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it("buckets IPv6 visitors by /64", () => {
    expect(rateLimitAddress("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitAddress("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitAddress("2001:db8:a:b:1:2:3:4")).toBe("2001:db8:a:b::/64");
    expect(rateLimitAddress("2001:0DB8:000A:000B::9")).toBe(
      "2001:db8:a:b::/64",
    );
    expect(rateLimitAddress("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });
}
