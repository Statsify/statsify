/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  MainTable,
  Sidebar,
  StatList,
  type StatPath,
  StatRow,
  type StatsGame,
  StatTable,
  SubTables,
  countAt,
  partsFor,
  readStat,
  usePage,
  useStats,
} from "./parts";
import {
  formatRecordTime,
  prettify,
  winstreaksHidden,
} from "@statsify/util/util";
import type {
  ApiModeFromGameModes,
  DuelsModes,
  PlayerStats,
} from "@statsify/schemas";

type Duels = Omit<PlayerStats["duels"], "scheme" | "icon">;
type Mode = ApiModeFromGameModes<DuelsModes>;
type Path = StatPath<Duels>;
type PlaceWith<K extends string> = Path extends infer P
  ? P extends `${infer Place}.${K}`
    ? Place
    : never
  : never;

const { Stat, StatLine } = partsFor<Duels>();

const WINS = {
  overall: "overall.wins",
  arena: "arena.wins",
  bedwars: "bedwars.overall.wins",
  blitzsg: "blitzsg.wins",
  bow: "bow.wins",
  spleef: "spleef.overallWins",
  boxing: "boxing.wins",
  bridge: "bridge.overall.wins",
  classic: "classic.overall.wins",
  combo: "combo.wins",
  megawalls: "megawalls.wins",
  nodebuff: "nodebuff.wins",
  op: "op.overall.wins",
  quake: "quake.wins",
  parkour: "parkour.wins",
  skywars: "skywars.overall.wins",
  sumo: "sumo.wins",
  uhc: "uhc.overall.wins",
} as const satisfies Record<Mode, Path>;

const TITLES = [
  "bedwars",
  "blitzsg",
  "bow",
  "spleef",
  "boxing",
  "bridge",
  "classic",
  "combo",
  "megawalls",
  "nodebuff",
  "op",
  "quake",
  "parkour",
  "skywars",
  "sumo",
  "uhc",
] as const satisfies Mode[];

const BOXED = ["classic", "op", "skywars"] as const satisfies Mode[];
type BoxedMode = (typeof BOXED)[number];
const isBoxed = (mode: Mode): mode is BoxedMode =>
  BOXED.some((boxed) => boxed === mode);

const SHOTS_FIRED: Partial<
  Record<Mode, Extract<Path, `${string}.shotsFired`>>
> = {
  overall: "overall.shotsFired",
  arena: "arena.shotsFired",
  blitzsg: "blitzsg.shotsFired",
  bow: "bow.shotsFired",
  bridge: "bridge.overall.shotsFired",
  classic: "classic.overall.shotsFired",
  op: "op.overall.shotsFired",
  quake: "quake.shotsFired",
  skywars: "skywars.overall.shotsFired",
  uhc: "uhc.overall.shotsFired",
};

type Place =
  | PlaceWith<"kdr">
  | "arena"
  | "parkour"
  | "spleef.bowSpleef"
  | "spleef.spleef";
const getPlace = (mode: Mode, submode: string | null) =>
  (submode ? `${mode}.${submode}` : mode) as Place;

const countsKills = (duels: Duels, place: Place): place is PlaceWith<"kdr"> =>
  "kdr" in (readStat(duels, place) as object);

const firesShots = (
  duels: Duels,
  place: Place,
): place is PlaceWith<"shotsFired"> =>
  "shotsFired" in (readStat(duels, place) as object);

const scoresGoals = (place: Place): place is PlaceWith<"goals"> =>
  place.startsWith("bridge.");

const streaksHidden = ({ overall }: Duels) => winstreaksHidden(overall);

function Overview({ mode }: { mode: Mode }) {
  const { submode } = usePage();
  const shotsFired = SHOTS_FIRED[mode];

  return (
    <Sidebar>
      <Stat path="tokens" color="§2" />
      <Stat path="pingRange" color="§a" suffix="ms" session={false} />
      <Stat path="overall.blocksPlaced" color="§9" />
      {shotsFired && <Stat path={shotsFired} color="§6" />}
      {mode === "quake" && <Stat path="quake.headshots" color="§3" />}
      {(mode === "blitzsg" || mode === "skywars") && (
        <Stat path={`${mode}.kit`} color="§e" format={prettify} />
      )}
      {mode === "bedwars" && (
        <Stat path="bedwars.overall.itemsPurchased" color="§d" />
      )}
      {mode === "parkour" && (
        <>
          <Stat
            path="parkour.bestTime"
            color="§d"
            format={formatRecordTime}
            unset
            session={false}
          />
          <Stat path="parkour.checkpoints" color="§5" />
        </>
      )}
      {mode === "spleef" && submode === "spleef" && (
        <Stat path="spleef.spleef.blocksBroken" color="§b" />
      )}
    </Sidebar>
  );
}

function Headline({
  mode,
  submode,
}: {
  mode: Exclude<Mode, BoxedMode>;
  submode: string | null;
}) {
  const duels = useStats<Duels>();
  const place = getPlace(mode, submode);
  const more = (
    <StatTable title="game.sections.more">
      <StatRow>
        {firesShots(duels, place) &&
          `${place}.shotsFired` !== SHOTS_FIRED[mode] && (
            <Stat path={`${place}.shotsFired`} color="§6" />
          )}
        {place === "uhc.overall" && <Stat path="uhc.gapplesEaten" color="§a" />}
      </StatRow>
    </StatTable>
  );

  return (
    <MainTable aside={more}>
      <StatRow>
        <Stat
          path={`${place}.winstreak`}
          color="§e"
          hidden={streaksHidden}
          session={false}
        />
        <Stat
          path={`${place}.bestWinstreak`}
          color="§e"
          hidden={streaksHidden}
          session={false}
        />
      </StatRow>
      <StatRow>
        <Stat path={`${place}.wins`} color="§a" />
        <Stat path={`${place}.losses`} color="§c" />
        <Stat path={`${place}.wlr`} color="§6" />
        {scoresGoals(place) && <Stat path={`${place}.goals`} color="§e" />}
      </StatRow>
      {place === "bedwars.overall" && (
        <StatRow>
          <Stat path="bedwars.overall.finalKills" color="§a" />
          <Stat path="bedwars.overall.finalDeaths" color="§c" />
          <Stat path="bedwars.overall.fkdr" color="§6" />
        </StatRow>
      )}
      {countsKills(duels, place) && (
        <StatRow>
          <Stat path={`${place}.kills`} color="§a" />
          <Stat path={`${place}.deaths`} color="§c" />
          <Stat path={`${place}.kdr`} color="§6" />
        </StatRow>
      )}
      {place === "bedwars.overall" && (
        <StatRow>
          <Stat path="bedwars.overall.bedsBroken" color="§a" />
          <Stat path="bedwars.overall.bedsLost" color="§c" />
          <Stat path="bedwars.overall.bblr" color="§6" />
        </StatRow>
      )}
    </MainTable>
  );
}

function BoxTable({
  mode,
  box,
  name,
}: {
  mode: BoxedMode;
  box: "overall" | "solo" | "doubles";
  name: string;
}) {
  const at = `${mode}.${box}` as const;

  return (
    <StatTable name={name}>
      <StatRow>
        <Stat
          path={`${at}.winstreak`}
          color="§e"
          hidden={streaksHidden}
          session={false}
        />
        <Stat
          path={`${at}.bestWinstreak`}
          color="§e"
          hidden={streaksHidden}
          session={false}
        />
      </StatRow>
      <StatRow>
        <Stat path={`${at}.wins`} color="§a" />
        <Stat path={`${at}.kills`} color="§a" />
      </StatRow>
      <StatRow>
        <Stat path={`${at}.losses`} color="§c" />
        <Stat path={`${at}.deaths`} color="§c" />
      </StatRow>
      <StatRow>
        <Stat path={`${at}.wlr`} color="§6" />
        <Stat path={`${at}.kdr`} color="§6" />
      </StatRow>
      {box !== "overall" && (
        <StatRow>
          <Stat path={`${at}.shotsFired`} color="§6" />
        </StatRow>
      )}
    </StatTable>
  );
}

function Boxes({ mode }: { mode: BoxedMode }) {
  return (
    <SubTables>
      <BoxTable mode={mode} box="overall" name="§6Overall" />
      <BoxTable mode={mode} box="solo" name="§6Solo" />
      <BoxTable mode={mode} box="doubles" name="§6Doubles" />
    </SubTables>
  );
}

function Titles() {
  const duels = useStats<Duels>();
  const titleWins = (mode: (typeof TITLES)[number]) =>
    countAt(duels, WINS[mode]);
  const sorted = TITLES.toSorted((a, b) => titleWins(b) - titleWins(a));
  const modes = ["overall", ...sorted] as const;

  return (
    <StatList title="game.sections.titles" plain session={false}>
      {modes.map((mode) => (
        <StatLine
          key={mode}
          path={WINS[mode]}
          name={duels[mode].titleFormatted}
          color="§f"
        />
      ))}
    </StatList>
  );
}

function Page({ mode, submode }: { mode: Mode; submode: string | null }) {
  if (isBoxed(mode)) return <Boxes mode={mode} />;

  return (
    <>
      <Headline mode={mode} submode={submode} />
      {mode === "overall" && <Titles />}
    </>
  );
}

export const DUELS_PAGE: StatsGame<Duels, Mode> = {
  Overview,
  Page,
  // BedWars and Spleef name their games without the mode, as the card does.
  heading: ({ mode, submode, submodes }) => {
    const own =
      (mode === "bedwars" && submode !== "overall") || mode === "spleef";
    const name = submodes.find(({ key }) => key === submode)?.name;
    return own && name ? { mode: name } : {};
  },
  level: (duels, mode) => {
    const {
      titleFormatted,
      titleLevelFormatted,
      nextTitleLevelFormatted,
      progression,
    } = duels[mode];
    return {
      key: WINS[mode],
      label: "stats.title",
      current: titleFormatted,
      natural: titleLevelFormatted,
      next: nextTitleLevelFormatted,
      progression,
      progress: "stats.progression.win",
    };
  },
  record: (mode, submode) =>
    isBoxed(mode) ? `${mode}.overall` : getPlace(mode, submode),
};
