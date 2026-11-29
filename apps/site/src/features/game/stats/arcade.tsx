/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ListRow,
  MainTable,
  Sidebar,
  StatList,
  type StatPath,
  StatRow,
  StatSearch,
  type StatsGame,
  StatTable,
  SubTables,
  countAt,
  modeName,
  partsFor,
  rankPaths,
  useMovedPaths,
  usePage,
  useStatList,
  useStats,
} from "./parts";
import {
  formatRaceTime,
  formatRecordTime,
  formatTime,
  prettify,
} from "@statsify/util/util";
import type {
  ApiModeFromGameModes,
  ArcadeModes,
  PlayerStats,
} from "@statsify/schemas";
import type { GameFrame } from "~/features/game/game-data";
import type { ReactNode } from "react";

type Arcade = PlayerStats["arcade"];
type Mode = ApiModeFromGameModes<ArcadeModes>;
type Path = StatPath<Arcade>;

const { Stat, StatLine, Ranking } = partsFor<Arcade>();

// Creeper Attack stores no wins, so Overall's ranking leaves it out.
const MODE_WINS = [
  ["blockingDead", "blockingDead.wins"],
  ["bountyHunters", "bountyHunters.wins"],
  ["disasters", "disasters.wins"],
  ["dragonWars", "dragonWars.wins"],
  ["dropper", "dropper.wins"],
  ["enderSpleef", "enderSpleef.wins"],
  ["farmHunt", "farmHunt.wins"],
  ["football", "football.wins"],
  ["galaxyWars", "galaxyWars.wins"],
  ["hideAndSeek", "hideAndSeek.overall.wins"],
  ["holeInTheWall", "holeInTheWall.wins"],
  ["hypixelSays", "hypixelSays.wins"],
  ["miniWalls", "miniWalls.wins"],
  ["partyGames", "partyGames.wins"],
  ["pixelPainters", "pixelPainters.wins"],
  ["pixelParty", "pixelParty.overall.wins"],
  ["seasonal", "seasonal.totalWins"],
  ["throwOut", "throwOut.wins"],
  ["zombies", "zombies.overall.wins"],
] as const satisfies [Mode, Path][];

const WINS: Path[] = MODE_WINS.map(([, path]) => path);

const winsName = (page: GameFrame) => (path: Path) =>
  modeName(page, MODE_WINS.find(([, wins]) => wins === path)?.[0] ?? path);

const ZOMBIES_MAPS = [
  ["deadEnd", "§#813781Dead End"],
  ["badBlood", "§#8f1721Bad Blood"],
  ["alienArcadium", "§#75ae00Alien Arcadium"],
  ["prison", "§#aaa5c2Prison"],
] as const;

const ZOMBIES_DIFFICULTIES = [
  ["overall", "§6Overall"],
  ["normal", "§aNormal"],
  ["hard", "§cHard"],
  ["rip", "§4RIP"],
] as const;

type ZombiesMap = Exclude<(typeof ZOMBIES_MAPS)[number][0], "alienArcadium">;
type ZombiesPlace =
  | "zombies.alienArcadium"
  | `zombies.${ZombiesMap}.${(typeof ZOMBIES_DIFFICULTIES)[number][0]}`;

const isZombiesMap = (submode: string | null): submode is ZombiesMap =>
  ZOMBIES_MAPS.some(([map]) => map !== "alienArcadium" && map === submode);

const zombiesWon = (place: ZombiesPlace) => (arcade: Arcade) =>
  countAt(arcade, `${place}.wins`) > 0;

const zombiesUnwon = (place: ZombiesPlace) => (arcade: Arcade) =>
  !zombiesWon(place)(arcade);

const SEASONAL_NAMES = {
  easterSimulator:
    "§#e775b0E§#d88fa1a§#c9a991s§#bac382t§#abdd72e§#9dec6er §#91e780S§#85e292i§#78dca4m§#6cd7b6u§#74c9bel§#85b8c1a§#97a7c5t§#a895c8o§#ba84cbr",
  grinchSimulator:
    "§#409384G§#4da995r§#59c0a6i§#66d6b7n§#7fe4c7c§#a5ebd7h §#ccf1e6S§#f2f8f6i§#e9c1c3m§#e08a90u§#d7535dl§#ca3541a§#b92f3dt§#a82838o§#972234r",
  halloweenSimulator:
    "§#f6921dH§#ea851ea§#de771fl§#d16a20l§#c55c21o§#b94f22w§#af4527e§#a94334e§#a34141n §#9e3f4fS§#983d5ci§#923b69m§#903b6eu§#903c70l§#903d72a§#903f73t§#904075o§#904177r",
  scubaSimulator:
    "§#ed4f46S§#ef5855c§#f06165u§#f26b74b§#f37484a §#f48a96S§#f4a6a9i§#f3c3bcm§#f3dfcfu§#e0ebd9l§#a8d5d0a§#70c0c8t§#38aabfo§#0095b6r",
};

const DROPPER_DIFFICULTIES = [
  ["hard", "§cHard"],
  ["medium", "§eMedium"],
  ["easy", "§aEasy"],
] as const;

const hasBestTime = ({ dropper }: Arcade) => dropper.bestTime > 0;

const raceTime = (time: number) => (time ? formatRaceTime(time) : "§7N/A");

function Overview({ mode }: { mode: Mode }) {
  return (
    <Sidebar>
      <Stat path="coins" color="§6" />
      <Stat path="coinConversions" color="§e" />
      <Stat path="wins" label="stats.arcadeWins" color="§b" />
      {mode === "disasters" && <Stat path="disasters.powerups" color="§5" />}
    </Sidebar>
  );
}

function Wins() {
  return (
    <Ranking
      paths={WINS}
      size={4}
      colors={["§b", "§a", "§e", "§6", "§c"]}
      name={winsName(usePage())}
    />
  );
}

function BlockingDead() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="blockingDead.wins" color="§e" />
        <Stat path="blockingDead.kills" color="§a" />
        <Stat path="blockingDead.headshots" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function BountyHunters() {
  return (
    <MainTable
      aside={
        <StatTable title="game.sections.weapons">
          <StatRow>
            <Stat path="bountyHunters.bowKills" color="§a" />
            <Stat path="bountyHunters.swordKills" color="§a" />
          </StatRow>
        </StatTable>
      }
    >
      <StatRow>
        <Stat path="bountyHunters.wins" color="§a" />
        <Stat path="bountyHunters.bountyKills" color="§e" />
      </StatRow>
      <StatRow>
        <Stat path="bountyHunters.kills" color="§a" />
        <Stat path="bountyHunters.deaths" color="§c" />
        <Stat path="bountyHunters.kdr" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function CreeperAttack() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="creeperAttack.maxWave" color="§a" session={false} />
      </StatRow>
    </MainTable>
  );
}

function DisastersList({
  title,
  list,
}: {
  title: string;
  list: "disasters.survivals" | "disasters.deaths";
}) {
  const arcade = useStats<Arcade>();
  const paths = useMovedPaths(useStatList<Arcade>(list));

  return (
    <StatList title={title} collapsed>
      {rankPaths(arcade, paths).map((path) => (
        <StatLine key={path} path={path} color="§f" />
      ))}
    </StatList>
  );
}

function Disasters() {
  return (
    <>
      <MainTable>
        <StatRow>
          <Stat path="disasters.wins" color="§a" />
          <Stat path="disasters.losses" color="§c" />
          <Stat path="disasters.wlr" color="§6" />
        </StatRow>
        <StatRow>
          <Stat path="disasters.gamesPlayed" color="§e" />
          <Stat path="disasters.playtime" color="§b" format={formatTime} />
          <Stat
            path="disasters.survivals.overall"
            label="stats.survivals"
            color="§d"
          />
        </StatRow>
      </MainTable>
      <DisastersList title="stats.survivals" list="disasters.survivals" />
      <DisastersList title="stats.deaths" list="disasters.deaths" />
    </>
  );
}

function DragonWars() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="dragonWars.wins" color="§e" />
        <Stat path="dragonWars.kills" color="§a" />
        <Stat path="dragonWars.mounts" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function DropperMaps() {
  const bestTimes = {
    hard: useStatList<Arcade>("dropper.hard.bestTime"),
    medium: useStatList<Arcade>("dropper.medium.bestTime"),
    easy: useStatList<Arcade>("dropper.easy.bestTime"),
  };
  const completions = {
    hard: useStatList<Arcade>("dropper.hard.completions"),
    medium: useStatList<Arcade>("dropper.medium.completions"),
    easy: useStatList<Arcade>("dropper.easy.completions"),
  };
  const moved = new Set(useMovedPaths(Object.values(completions).flat()));

  return (
    <StatSearch>
      <StatList title="game.sections.bestTimes" pairs collapsed session={false}>
        {DROPPER_DIFFICULTIES.map(([difficulty, name]) => (
          <ListRow key={difficulty} name={name}>
            {bestTimes[difficulty].map((path) => (
              <StatLine
                key={path}
                path={path}
                color="§f"
                format={raceTime}
                unset
              />
            ))}
          </ListRow>
        ))}
      </StatList>
      <StatList title="game.sections.completions" pairs collapsed>
        {DROPPER_DIFFICULTIES.map(([difficulty, name]) => (
          <ListRow key={difficulty} name={name}>
            {completions[difficulty]
              .filter((path) => moved.has(path))
              .map((path) => (
                <StatLine key={path} path={path} color="§f" />
              ))}
          </ListRow>
        ))}
      </StatList>
    </StatSearch>
  );
}

function Dropper() {
  return (
    <>
      <MainTable>
        <StatRow>
          <Stat path="dropper.wins" color="§a" />
          <Stat path="dropper.fails" color="§c" />
          <Stat path="dropper.mapsCompleted" color="§e" />
        </StatRow>
        <StatRow>
          <Stat path="dropper.gamesPlayed" color="§b" />
          <Stat path="dropper.gamesFinished" color="§3" />
        </StatRow>
        <StatRow>
          <Stat
            path="dropper.bestTime"
            color="§d"
            format={formatRecordTime}
            unset
            session={false}
            shown={hasBestTime}
          />
          <Stat path="dropper.flawlessGames" color="§5" shown={hasBestTime} />
        </StatRow>
      </MainTable>
      <DropperMaps />
    </>
  );
}

function EnderSpleef() {
  return (
    <MainTable
      aside={
        <StatTable title="stats.powerupActivations" color="§b">
          <StatRow>
            <Stat path="enderSpleef.bigShot" color="§a" />
            <Stat path="enderSpleef.tripleShot" color="§c" />
            <Stat
              path="enderSpleef.powerupActivations"
              label="stats.total"
              glossary="powerupActivations"
              color="§6"
            />
          </StatRow>
        </StatTable>
      }
    >
      <StatRow>
        <Stat path="enderSpleef.wins" color="§a" />
        <Stat path="enderSpleef.blocksBroken" color="§c" />
        <Stat path="enderSpleef.trail" color="§6" format={prettify} />
      </StatRow>
    </MainTable>
  );
}

function FarmHunt() {
  return (
    <MainTable
      name="§6Overall"
      aside={
        <>
          <StatTable name="§6Animal">
            <StatRow>
              <Stat path="farmHunt.animalWins" label="stats.wins" color="§e" />
              <Stat
                path="farmHunt.animalKills"
                label="stats.kills"
                color="§a"
              />
            </StatRow>
          </StatTable>
          <StatTable name="§6Hunter">
            <StatRow>
              <Stat path="farmHunt.hunterWins" label="stats.wins" color="§e" />
              <Stat
                path="farmHunt.hunterKills"
                label="stats.kills"
                color="§a"
              />
            </StatRow>
          </StatTable>
        </>
      }
    >
      <StatRow>
        <Stat path="farmHunt.wins" color="§e" />
        <Stat path="farmHunt.kills" color="§a" />
        <Stat path="farmHunt.tauntsUsed" color="§b" />
        <Stat path="farmHunt.poopCollected" color="§#a7673f" />
      </StatRow>
    </MainTable>
  );
}

function Football() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="football.wins" color="§a" />
        <Stat path="football.goals" color="§b" />
      </StatRow>
      <StatRow>
        <Stat path="football.kicks" color="§e" />
        <Stat path="football.powerKicks" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function GalaxyWars() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="galaxyWars.wins" color="§a" />
        <Stat path="galaxyWars.rebelKills" color="§c" />
        <Stat path="galaxyWars.empireKills" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="galaxyWars.kills" color="§a" />
        <Stat path="galaxyWars.deaths" color="§c" />
        <Stat path="galaxyWars.kdr" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function HideAndSeek() {
  return (
    <MainTable
      name="§6Overall"
      aside={
        <>
          <StatTable name="§6Party Pooper">
            <StatRow>
              <Stat path="hideAndSeek.partyPooper.wins" color="§a" />
              <Stat path="hideAndSeek.partyPooper.hiderWins" color="§e" />
              <Stat path="hideAndSeek.partyPooper.seekerWins" color="§b" />
            </StatRow>
            <StatRow>
              <Stat
                path="hideAndSeek.objectivesCompleted"
                label="stats.objectives"
                color="§a"
              />
              <Stat path="hideAndSeek.kills" color="§b" />
            </StatRow>
          </StatTable>
          <StatTable name="§6Prop Hunt">
            <StatRow>
              <Stat path="hideAndSeek.propHunt.wins" color="§a" />
              <Stat path="hideAndSeek.propHunt.hiderWins" color="§e" />
              <Stat path="hideAndSeek.propHunt.seekerWins" color="§b" />
            </StatRow>
          </StatTable>
        </>
      }
    >
      <StatRow>
        <Stat path="hideAndSeek.overall.wins" color="§a" />
        <Stat path="hideAndSeek.overall.hiderWins" color="§e" />
        <Stat path="hideAndSeek.overall.seekerWins" color="§b" />
      </StatRow>
    </MainTable>
  );
}

function HoleInTheWall() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="holeInTheWall.wins" color="§a" />
        <Stat path="holeInTheWall.wallsFaced" color="§c" />
      </StatRow>
      <StatRow>
        <Stat
          path="holeInTheWall.highestScoreQualifications"
          color="§b"
          session={false}
        />
        <Stat
          path="holeInTheWall.highestScoreFinals"
          color="§6"
          session={false}
        />
      </StatRow>
    </MainTable>
  );
}

function SaysTable({
  place,
  name,
}: {
  place: "simonSays" | "santaSays";
  name: string;
}) {
  return (
    <StatTable name={name}>
      <StatRow>
        <Stat path={`hypixelSays.${place}.wins`} color="§a" />
        <Stat
          path={`hypixelSays.${place}.roundsWon`}
          label="stats.roundWins"
          color="§b"
        />
      </StatRow>
      <StatRow>
        <Stat path={`hypixelSays.${place}.points`} color="§e" />
        <Stat
          path={`hypixelSays.${place}.maxScore`}
          label="stats.maxPoints"
          color="§6"
          session={false}
        />
      </StatRow>
    </StatTable>
  );
}

function HypixelSays() {
  return (
    <>
      <MainTable name="§6Hypixel Says">
        <StatRow>
          <Stat path="hypixelSays.wins" color="§a" />
          <Stat
            path="hypixelSays.roundsWon"
            label="stats.roundWins"
            color="§b"
          />
        </StatRow>
        <StatRow>
          <Stat path="hypixelSays.points" color="§e" />
          <Stat
            path="hypixelSays.maxScore"
            label="stats.maxPoints"
            color="§6"
            session={false}
          />
        </StatRow>
      </MainTable>
      <SubTables>
        <SaysTable place="simonSays" name="§6Simon Says" />
        <SaysTable place="santaSays" name="§6Santa Says" />
      </SubTables>
    </>
  );
}

function MiniWalls() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="miniWalls.finalKills" color="§a" />
        <Stat path="miniWalls.wins" color="§e" />
        <Stat path="miniWalls.kit" color="§b" format={prettify} />
      </StatRow>
      <StatRow>
        <Stat path="miniWalls.kills" color="§a" />
        <Stat path="miniWalls.deaths" color="§c" />
        <Stat path="miniWalls.kdr" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="miniWalls.witherKills" color="§#417286" />
        <Stat path="miniWalls.witherDamage" color="§#0668af" />
      </StatRow>
    </MainTable>
  );
}

function PartyGames() {
  const bestTimes = useStatList<Arcade>("partyGames.bestTimes");
  const bestScores = useStatList<Arcade>("partyGames.bestScores");
  const roundWins = useMovedPaths(useStatList<Arcade>("partyGames.roundWins"));

  return (
    <>
      <MainTable>
        <StatRow>
          <Stat path="partyGames.wins" color="§a" />
          <Stat
            path="partyGames.roundsWon"
            label="stats.roundWins"
            color="§e"
          />
          <Stat path="partyGames.starsEarned" color="§6" />
        </StatRow>
      </MainTable>
      <StatList title="game.sections.bestTimes" session={false}>
        {bestTimes.map((path) => (
          <StatLine key={path} path={path} color="§a" format={raceTime} unset />
        ))}
      </StatList>
      <StatList title="game.sections.bestScores" pairs session={false}>
        {bestScores.map((path) => (
          <StatLine key={path} path={path} color="§a" />
        ))}
      </StatList>
      <StatList title="stats.roundWins" pairs collapsed>
        {roundWins.map((path) => (
          <StatLine key={path} path={path} color="§a" />
        ))}
      </StatList>
    </>
  );
}

function PixelPainters() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="pixelPainters.wins" color="§a" />
      </StatRow>
    </MainTable>
  );
}

function PixelPartyTable({
  place,
  name,
}: {
  place: "normal" | "hyper";
  name: string;
}) {
  return (
    <StatTable name={name}>
      <StatRow>
        <Stat path={`pixelParty.${place}.wins`} color="§a" />
        <Stat path={`pixelParty.${place}.losses`} color="§c" />
        <Stat path={`pixelParty.${place}.wlr`} color="§6" />
      </StatRow>
      <StatRow>
        <Stat path={`pixelParty.${place}.gamesPlayed`} color="§b" />
      </StatRow>
    </StatTable>
  );
}

function PixelParty() {
  return (
    <>
      <MainTable name="§6Overall">
        <StatRow>
          <Stat path="pixelParty.overall.wins" color="§a" />
          <Stat path="pixelParty.overall.losses" color="§c" />
          <Stat path="pixelParty.overall.wlr" color="§6" />
        </StatRow>
        <StatRow>
          <Stat path="pixelParty.overall.gamesPlayed" color="§b" />
          <Stat path="pixelParty.roundsCompleted" color="§e" />
          <Stat path="pixelParty.powerupsCollected" color="§d" />
        </StatRow>
      </MainTable>
      <SubTables>
        <PixelPartyTable place="normal" name="§eNormal" />
        <PixelPartyTable place="hyper" name="§dHyper" />
      </SubTables>
    </>
  );
}

function Seasonal() {
  return (
    <SubTables>
      <StatTable name={SEASONAL_NAMES.easterSimulator}>
        <StatRow>
          <Stat path="seasonal.easterSimulator.wins" color="§d" />
          <Stat path="seasonal.easterSimulator.eggsFound" color="§e" />
        </StatRow>
      </StatTable>
      <StatTable name={SEASONAL_NAMES.grinchSimulator}>
        <StatRow>
          <Stat path="seasonal.grinchSimulator.wins" color="§a" />
          <Stat path="seasonal.grinchSimulator.giftsFound" color="§c" />
        </StatRow>
      </StatTable>
      <StatTable name={SEASONAL_NAMES.halloweenSimulator}>
        <StatRow>
          <Stat path="seasonal.halloweenSimulator.wins" color="§6" />
          <Stat path="seasonal.halloweenSimulator.candyFound" color="§5" />
        </StatRow>
      </StatTable>
      <StatTable name={SEASONAL_NAMES.scubaSimulator}>
        <StatRow>
          <Stat path="seasonal.scubaSimulator.wins" color="§e" />
          <Stat path="seasonal.scubaSimulator.points" color="§b" />
        </StatRow>
      </StatTable>
    </SubTables>
  );
}

function ThrowOut() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="throwOut.wins" color="§e" />
        <Stat path="throwOut.kills" color="§a" />
        <Stat path="throwOut.deaths" color="§c" />
        <Stat path="throwOut.kdr" color="§6" />
      </StatRow>
    </MainTable>
  );
}

function ZombiesTable({
  place,
  name,
  headline = false,
}: {
  place: ZombiesPlace;
  name?: string;
  headline?: boolean;
}) {
  const Table = headline ? MainTable : StatTable;
  const { session } = usePage();

  return (
    <Table name={name}>
      <StatRow>
        <Stat
          path={`${place}.wins`}
          color="§a"
          shown={session ? undefined : zombiesWon(place)}
        />
        <Stat
          path={`${place}.bestRound`}
          color="§a"
          session={false}
          shown={zombiesUnwon(place)}
        />
        <Stat path={`${place}.kills`} color="§e" />
        <Stat path={`${place}.deaths`} color="§c" />
      </StatRow>
      <StatRow>
        <Stat
          path={`${place}.fastestWin`}
          color="§b"
          format={formatRecordTime}
          unset
          session={false}
        />
        <Stat path={`${place}.totalRounds`} color="§d" session={false} />
        <Stat path={`${place}.doorsOpened`} color="§9" session={false} />
      </StatRow>
    </Table>
  );
}

function ZombiesMapTable({
  map,
  name,
}: {
  map: (typeof ZOMBIES_MAPS)[number][0];
  name: string;
}) {
  const place: ZombiesPlace =
    map === "alienArcadium"
      ? "zombies.alienArcadium"
      : `zombies.${map}.overall`;

  return (
    <StatTable name={name}>
      <StatRow>
        <Stat path={`${place}.wins`} color="§a" />
        <Stat
          path={`${place}.fastestWin`}
          color="§e"
          format={formatRecordTime}
          unset
          session={false}
          shown={zombiesWon(place)}
        />
        <Stat
          path={`${place}.bestRound`}
          color="§e"
          session={false}
          shown={zombiesUnwon(place)}
        />
      </StatRow>
    </StatTable>
  );
}

function Zombies({ submode }: { submode: string | null }) {
  if (submode === "alienArcadium")
    return <ZombiesTable place="zombies.alienArcadium" headline />;

  if (isZombiesMap(submode)) {
    return (
      <SubTables>
        {ZOMBIES_DIFFICULTIES.map(([difficulty, name]) => (
          <ZombiesTable
            key={difficulty}
            place={`zombies.${submode}.${difficulty}`}
            name={name}
          />
        ))}
      </SubTables>
    );
  }

  return (
    <>
      <MainTable name="§6Overall">
        <StatRow>
          <Stat path="zombies.overall.wins" color="§a" />
          <Stat path="zombies.overall.kills" color="§e" />
          <Stat path="zombies.overall.deaths" color="§c" />
        </StatRow>
        <StatRow>
          <Stat path="zombies.overall.totalRounds" color="§d" session={false} />
          <Stat path="zombies.overall.doorsOpened" color="§9" />
        </StatRow>
      </MainTable>
      <SubTables>
        {ZOMBIES_MAPS.map(([map, name]) => (
          <ZombiesMapTable key={map} map={map} name={name} />
        ))}
      </SubTables>
    </>
  );
}

const PAGES: Record<Exclude<Mode, "overall" | "zombies">, () => ReactNode> = {
  blockingDead: BlockingDead,
  bountyHunters: BountyHunters,
  creeperAttack: CreeperAttack,
  disasters: Disasters,
  dragonWars: DragonWars,
  dropper: Dropper,
  enderSpleef: EnderSpleef,
  farmHunt: FarmHunt,
  football: Football,
  galaxyWars: GalaxyWars,
  hideAndSeek: HideAndSeek,
  holeInTheWall: HoleInTheWall,
  hypixelSays: HypixelSays,
  miniWalls: MiniWalls,
  partyGames: PartyGames,
  pixelPainters: PixelPainters,
  pixelParty: PixelParty,
  seasonal: Seasonal,
  throwOut: ThrowOut,
};

function Page({ mode, submode }: { mode: Mode; submode: string | null }) {
  if (mode === "overall") return <Wins />;
  if (mode === "zombies") return <Zombies submode={submode} />;
  const ModePage = PAGES[mode];
  return <ModePage />;
}

const record: StatsGame<Arcade, Mode>["record"] = (mode, submode) => {
  if (mode === "overall") return "";
  if (mode === "creeperAttack" || mode === "seasonal") return null;
  if (mode === "hideAndSeek" || mode === "pixelParty") return `${mode}.overall`;
  if (mode !== "zombies") return mode;
  if (submode === "alienArcadium") return "zombies.alienArcadium";
  return isZombiesMap(submode)
    ? `zombies.${submode}.overall`
    : "zombies.overall";
};

export const ARCADE_PAGE: StatsGame<Arcade, Mode> = {
  Overview,
  Page,
  heading: ({ mode }) => (mode === "overall" ? { word: "game.wins" } : {}),
  level: () => null,
  record,
};
