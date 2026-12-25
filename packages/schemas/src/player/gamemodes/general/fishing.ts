/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Field } from "#metadata";
import { add } from "@statsify/math";
import type { APIData } from "@statsify/util";

export const FISHING_ENVIRONMENTS = ["water", "lava", "ice"] as const;
export type FishingEnvironment = (typeof FISHING_ENVIRONMENTS)[number];

export const FISHING_CATCH_TYPES = ["fish", "junk", "treasure", "plant", "creature"] as const;

export const FISHING_MYTHICAL_FISH = [
  { id: "helios", name: "Ember of Helios", rarity: "common", maxWeight: 15 },
  { id: "selene", name: "Dust of Selene", rarity: "common", maxWeight: 15 },
  { id: "nyx", name: "Shadow of Nyx", rarity: "uncommon", maxWeight: 25 },
  {
    id: "aphrodite",
    name: "Heart of Aphrodite",
    rarity: "uncommon",
    maxWeight: 25,
  },
  { id: "zeus", name: "Spark of Zeus", rarity: "rare", maxWeight: 40 },
  { id: "demeter", name: "Spirit of Demeter", rarity: "rare", maxWeight: 40 },
  { id: "archimedes", name: "Automaton of Daedalus", rarity: "ultra_rare" },
  { id: "hades", name: "Wrath of Hades", rarity: "ultra_rare" },
] as const;

type FishingMythicalId = (typeof FISHING_MYTHICAL_FISH)[number]["id"];

export const FISHING_SPECIAL_FISH = [
  "puffer_emoji",
  "nemo",
  "knockback_slimeball",
  "hot_potato",
  "fish_monger_suit_helmet",
  "fish_monger_suit_chestplate",
  "fish_monger_suit_leggings",
  "fish_monger_suit_boots",
  "barnacle",
  "leviathan",
  "star_eater_scales",
  "rubber_duck",
  "oops_the_fish",
  "shark",
  "sea_bass",
  "sunscreen",
  "pile_of_sand",
  // Hypixel also still sends the old "mahi-mahi" id next to this one
  "mahi_mahi",
  "lucent_bee_hive",
  "spook_the_fish",
  "chocolate_bar",
  "pumpkin_spice_latte",
  "angler",
  "pumpkin_pie",
  "eyeball",
  "wayfinders_compass",
  "molten_iron",
  "regular_fish",
  "lava_shark",
  "chill_the_fish_3",
  "frozen_fish",
  "festival_pufferfish_hat",
  "eggnog",
  "dawning_snowball",
  "frozen_meal",
  "festive_lights",
  "egg_the_fish",
  "cracked_egg",
  "raw_ham",
  "carrot",
  "soggy_hot_cross_bun",
  "clay_ball",
  "rose",
  "cherry_blossom",
  "poisonous_potato",
  "golden_apple",
  "burnt_plant",
] as const;

// One field per id, so reordering the registry can't shift stored values
const createMythicalStats = (ids: FishingMythicalId[]) => {
  class MythicalStats {
    [id: string]: number;

    constructor(value: (id: FishingMythicalId) => number) {
      Object.assign(this, Object.fromEntries(ids.map((id) => [id, value(id)])));
    }
  }

  for (const id of ids)
    Field({ type: () => Number, leaderboard: { enabled: false } })(MythicalStats.prototype, id);

  return MythicalStats as unknown as new (
    value: (id: FishingMythicalId) => number
  ) => Record<FishingMythicalId, number>;
};

const FishingMythicalStats = createMythicalStats(
  FISHING_MYTHICAL_FISH.map((mythical) => mythical.id)
);

export class FishingEnvironmentStats {
  @Field({ leaderboard: { enabled: false } })
  fish: number;

  @Field({ leaderboard: { enabled: false } })
  junk: number;

  @Field({ leaderboard: { enabled: false } })
  treasure: number;

  @Field({ leaderboard: { enabled: false } })
  plant: number;

  @Field({ leaderboard: { enabled: false } })
  creature: number;

  @Field({ leaderboard: { enabled: false } })
  mythical: number;

  @Field({ leaderboard: { enabled: false } })
  total: number;

  constructor(data: APIData = {}) {
    this.fish = data.fish;
    this.junk = data.junk;
    this.treasure = data.treasure;
    this.plant = data.plant;
    this.creature = data.creature;
    this.mythical = data.orb;
    this.total = add(this.fish, this.junk, this.treasure, this.plant, this.creature, this.mythical);
  }
}

export class FishingEnchantments {
  @Field({ leaderboard: { enabled: false } })
  luck: number;

  @Field({ leaderboard: { enabled: false } })
  lure: number;

  @Field({ leaderboard: { enabled: false } })
  mythicalHook: number;

  @Field({ leaderboard: { enabled: false } })
  collector: number;

  @Field({ leaderboard: { enabled: false } })
  dumpsterDiver: number;

  @Field({ leaderboard: { enabled: false } })
  vulcansBlessing: number;

  @Field({ leaderboard: { enabled: false } })
  neptunesFury: number;

  @Field({ leaderboard: { enabled: false } })
  herbivore: number;

  constructor(data: APIData = {}) {
    this.luck = data.luck?.level;
    this.lure = data.lure?.level;
    this.mythicalHook = data.mythical_hook?.level;
    this.collector = data.collector?.level;
    this.dumpsterDiver = data.dumpster_diver?.level;
    this.vulcansBlessing = data.vulcans_blessing?.level;
    this.neptunesFury = data.neptunes_fury?.level;
    this.herbivore = data.herbivore?.level;
  }
}

export class FishingFireproofing {
  @Field({ leaderboard: { enabled: false } })
  scales: number;

  @Field({ leaderboard: { enabled: false } })
  sealant: number;

  @Field({ leaderboard: { enabled: false } })
  flame: number;

  constructor(data: APIData = {}) {
    this.scales = data.scales;
    this.sealant = data.sealant;
    this.flame = data.flame;
  }
}

export class Fishing {
  @Field()
  totalCatches: number;

  @Field({ leaderboard: { enabled: false } })
  fish: number;

  @Field({ leaderboard: { enabled: false } })
  junk: number;

  @Field({ leaderboard: { enabled: false } })
  treasure: number;

  @Field({ leaderboard: { enabled: false } })
  plant: number;

  @Field({ leaderboard: { enabled: false } })
  creature: number;

  @Field({ leaderboard: { fieldName: "Mythical Fish" } })
  mythical: number;

  @Field({ leaderboard: { enabled: false } })
  special: number;

  @Field()
  water: FishingEnvironmentStats;

  @Field()
  lava: FishingEnvironmentStats;

  @Field()
  ice: FishingEnvironmentStats;

  @Field({ type: () => FishingMythicalStats })
  mythicals: Record<FishingMythicalId, number>;

  @Field({ type: () => FishingMythicalStats })
  mythicalWeights: Record<FishingMythicalId, number>;

  @Field()
  activeRod: string;

  @Field()
  activeHookTrail: string;

  @Field()
  enchants: FishingEnchantments;

  @Field()
  fireproofing: FishingFireproofing;

  constructor(mainLobby: APIData = {}) {
    const fishing = mainLobby.fishing ?? {};
    const permanent: APIData = fishing.stats?.permanent ?? {};

    this.water = new FishingEnvironmentStats(permanent.water);
    this.lava = new FishingEnvironmentStats(permanent.lava);
    this.ice = new FishingEnvironmentStats(permanent.ice);

    this.fish = add(this.water.fish, this.lava.fish, this.ice.fish);
    this.junk = add(this.water.junk, this.lava.junk, this.ice.junk);
    this.treasure = add(this.water.treasure, this.lava.treasure, this.ice.treasure);
    this.plant = add(this.water.plant, this.lava.plant, this.ice.plant);
    this.creature = add(this.water.creature, this.lava.creature, this.ice.creature);

    this.mythicals = new FishingMythicalStats((id) => fishing.orbs?.[id]);
    this.mythicalWeights = new FishingMythicalStats((id) => fishing.orbs?.weight?.[id]);
    this.mythical = add(...Object.values(this.mythicals));

    this.totalCatches = add(
      this.fish,
      this.junk,
      this.treasure,
      this.plant,
      this.creature,
      this.mythical
    );

    this.special = FISHING_SPECIAL_FISH.filter((id) => fishing.special_fish?.[id] === true).length;

    this.activeRod = fishing.activeFishingRod;
    this.activeHookTrail =
      fishing.activeFishHookTrail === "none" ? undefined : fishing.activeFishHookTrail;

    this.enchants = new FishingEnchantments(fishing.enchants);
    this.fireproofing = new FishingFireproofing(fishing.fireproofing);
  }
}
