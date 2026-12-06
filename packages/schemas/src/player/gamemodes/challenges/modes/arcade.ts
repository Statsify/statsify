/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "#api-data";
import { removeFormatting } from "@statsify/format";
import { Field } from "#metadata";
import { FormattedGame } from "#game";
import { add } from "@statsify/math";
import { challengeFieldData } from "../util.js";
import type { GameChallenges } from "../game-challenges.js";

export class ArcadeChallenges implements GameChallenges {
  @Field(challengeFieldData)
  farmHunt: number;

  @Field(challengeFieldData)
  blockingDead: number;

  @Field(challengeFieldData)
  bountyHunters: number;

  @Field(challengeFieldData)
  creeperAttack: number;

  @Field(challengeFieldData)
  dragonWars: number;

  @Field(challengeFieldData)
  dropper: number;

  @Field(challengeFieldData)
  enderSpleef: number;

  @Field(challengeFieldData)
  galaxyWars: number;

  @Field(challengeFieldData)
  throwOut: number;

  @Field(challengeFieldData)
  holeInTheWall: number;

  @Field(challengeFieldData)
  hypixelSays: number;

  @Field(challengeFieldData)
  pixelPainters: number;

  @Field(challengeFieldData)
  partyGames: number;

  @Field(challengeFieldData)
  football: number;

  @Field(challengeFieldData)
  miniWalls: number;

  @Field(challengeFieldData)
  zombies: number;

  @Field(challengeFieldData)
  hideAndSeek: number;

  @Field(challengeFieldData)
  pixelParty: number;

  @Field({
    leaderboard: {
      fieldName: `${removeFormatting(FormattedGame.ARCADE)} Total`,
      name: "Total",
    },
  })
  total: number;

  constructor(challenges: APIData) {
    this.farmHunt = challenges.ARCADE__farm_hunt_challenge;
    this.blockingDead = challenges.ARCADE__blocking_dead_challenge;
    this.bountyHunters = challenges.ARCADE__bounty_hunter_challenge;
    this.creeperAttack = challenges.ARCADE__creeper_attack_challenge;
    this.dragonWars = challenges.ARCADE__dragon_wars_challenge;
    this.dropper = challenges.ARCADE__dropper_challenge;
    this.enderSpleef = challenges.ARCADE__ender_spleef_challenge;
    this.galaxyWars = challenges.ARCADE__galaxy_wars_challenge;
    this.throwOut = challenges.ARCADE__throw_out_challenge;
    this.holeInTheWall = challenges.ARCADE__hole_in_the_wall_challenge;
    this.hypixelSays = challenges.ARCADE__hypixel_says_challenge;
    this.pixelPainters = challenges.ARCADE__pixel_painters_challenge;
    this.partyGames = challenges.ARCADE__party_games_challenge;
    this.football = challenges.ARCADE__football_challenge;
    this.miniWalls = challenges.ARCADE__mini_walls_challenge;
    this.zombies = challenges.ARCADE__zombies_challenge;
    this.hideAndSeek = challenges.ARCADE__hide_and_seek_challenge;
    this.pixelParty = challenges.ARCADE__pixel_party_challenge;

    this.total = add(
      this.farmHunt,
      this.blockingDead,
      this.bountyHunters,
      this.creeperAttack,
      this.dragonWars,
      this.dropper,
      this.enderSpleef,
      this.galaxyWars,
      this.throwOut,
      this.holeInTheWall,
      this.hypixelSays,
      this.pixelPainters,
      this.partyGames,
      this.football,
      this.miniWalls,
      this.zombies,
      this.hideAndSeek,
      this.pixelParty
    );
  }
}
