/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  BlockingDead,
  BountyHunters,
  CreeperAttack,
  Disasters,
  DragonWars,
  Dropper,
  EnderSpleef,
  FarmHunt,
  Football,
  GalaxyWars,
  HideAndSeek,
  HoleInTheWall,
  HypixelSays,
  MiniWalls,
  PartyGames,
  PixelPainters,
  PixelParty,
  Seasonal,
  ThrowOut,
  Zombies,
} from "./mode.js";
import { type ExtractGameModes, GameModes } from "#game";
import { Field } from "#metadata";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

export const ARCADE_MODES = new GameModes([
  { api: "overall" },
  { api: "blockingDead", hypixel: "DAYONE", aliases: ["bd"] },
  { api: "bountyHunters", hypixel: "ONEINTHEQUIVER", aliases: ["bh", "oitq"] },
  { api: "creeperAttack", hypixel: "DEFENDER", aliases: ["ca"] },
  {
    api: "disasters",
    hypixel: "DISASTERS",
    submodes: [{ api: "overall" }, { api: "survivals", aliases: ["surv"] }, { api: "deaths" }],
  },
  { api: "dragonWars", hypixel: "DRAGONWARS2", aliases: ["dw"] },
  {
    api: "dropper",
    hypixel: "DROPPER",
    submodes: [{ api: "overall" }, { api: "bestTimes" }, { api: "completions" }],
  },
  { api: "enderSpleef", hypixel: "ENDER", aliases: ["es"] },
  { api: "farmHunt", hypixel: "FARM_HUNT", aliases: ["fh"] },
  { api: "football", hypixel: "SOCCER", aliases: ["soccer"] },
  { api: "galaxyWars", hypixel: "STARWARS", aliases: ["gw", "starwars"] },
  { api: "hideAndSeek", aliases: ["hns"] },
  { api: "holeInTheWall", hypixel: "HOLE_IN_THE_WALL", aliases: ["hitw"] },
  { api: "hypixelSays", hypixel: "SIMON_SAYS", aliases: ["simonSays", "hs"] },
  { api: "miniWalls", hypixel: "MINI_WALLS", aliases: ["mw"] },
  {
    api: "partyGames",
    hypixel: "PARTY",
    aliases: ["pg"],
    submodes: [{ api: "overall" }, { api: "roundWins" }],
  },
  { api: "pixelPainters", hypixel: "DRAW_THEIR_THING", aliases: ["ppaint"] },
  { api: "pixelParty", hypixel: "PIXEL_PARTY", aliases: ["pp"] },
  { api: "seasonal" },
  { api: "throwOut", hypixel: "THROW_OUT", aliases: ["to"] },
  {
    api: "zombies",
    aliases: ["zb"],
    submodes: [
      { api: "overall" },
      { api: "deadEnd", aliases: ["de"] },
      { api: "badBlood", aliases: ["bb"] },
      { api: "alienArcadium", aliases: ["aa"] },
      { api: "prison" },
    ],
  },

  {
    hypixel: "HIDE_AND_SEEK_PARTY_POOPER",
    formatted: "Hide and Seek Party Pooper",
  },
  { hypixel: "HIDE_AND_SEEK_PROP_HUNT", formatted: "Hide and Seek Prop Hunt" },
] as const);

export type ArcadeModes = ExtractGameModes<typeof ARCADE_MODES>;

export class Arcade {
  @Field()
  coins: number;

  @Field()
  wins: number;

  @Field()
  coinConversions: number;

  @Field()
  blockingDead: BlockingDead;

  @Field()
  bountyHunters: BountyHunters;

  @Field()
  creeperAttack: CreeperAttack;

  @Field()
  disasters: Disasters;

  @Field()
  dragonWars: DragonWars;

  @Field()
  dropper: Dropper;

  @Field()
  enderSpleef: EnderSpleef;

  @Field()
  farmHunt: FarmHunt;

  @Field()
  football: Football;

  @Field()
  galaxyWars: GalaxyWars;

  @Field()
  hideAndSeek: HideAndSeek;

  @Field()
  holeInTheWall: HoleInTheWall;

  @Field()
  hypixelSays: HypixelSays;

  @Field()
  miniWalls: MiniWalls;

  @Field()
  partyGames: PartyGames;

  @Field()
  pixelPainters: PixelPainters;

  @Field()
  pixelParty: PixelParty;

  @Field()
  seasonal: Seasonal;

  @Field()
  throwOut: ThrowOut;

  @Field()
  zombies: Zombies;

  constructor(data: APIData, ap: APIData) {
    this.coins = data.coins;
    this.coinConversions = data.stamp_level;

    this.blockingDead = new BlockingDead(data);
    this.bountyHunters = new BountyHunters(data);
    this.creeperAttack = new CreeperAttack(data);
    this.disasters = new Disasters(data?.disasters?.stats, ap);
    this.dragonWars = new DragonWars(data, ap);
    this.dropper = new Dropper(data?.dropper);
    this.enderSpleef = new EnderSpleef(data);
    this.farmHunt = new FarmHunt(data);
    this.football = new Football(data);
    this.galaxyWars = new GalaxyWars(data);
    this.hideAndSeek = new HideAndSeek(data, ap);
    this.holeInTheWall = new HoleInTheWall(data);
    this.hypixelSays = new HypixelSays(data);
    this.miniWalls = new MiniWalls(data);
    this.partyGames = new PartyGames(data);
    this.pixelPainters = new PixelPainters(data);
    this.pixelParty = new PixelParty(data);
    this.seasonal = new Seasonal(data);
    this.throwOut = new ThrowOut(data);
    this.zombies = new Zombies(data);

    this.wins = add(
      this.blockingDead.wins,
      this.bountyHunters.wins,
      this.disasters.wins,
      this.dragonWars.wins,
      this.dropper.wins,
      this.enderSpleef.wins,
      this.farmHunt.wins,
      this.football.wins,
      this.galaxyWars.wins,
      this.hideAndSeek.overall.wins,
      this.holeInTheWall.wins,
      this.hypixelSays.wins,
      this.miniWalls.wins,
      this.partyGames.wins,
      this.pixelPainters.wins,
      this.pixelParty.overall.wins,
      this.seasonal.totalWins,
      this.throwOut.wins,
      this.zombies.overall.wins
    );
  }
}

export * from "./mode.js";
export * from "./seasonal-mode.js";
