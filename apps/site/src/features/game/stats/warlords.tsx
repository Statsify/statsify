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
  StatRow,
  type StatsGame,
  StatTable,
  getList,
  partsFor,
  usePage,
  useStats,
} from "./parts";
import type {
  ApiModeFromGameModes,
  PlayerStats,
  WarlordsModes,
} from "@statsify/schemas";
import { prettify } from "@statsify/util/util";

type Warlords = PlayerStats["warlords"];
type Mode = ApiModeFromGameModes<WarlordsModes>;

const CLASSES = [
  "mage",
  "warrior",
  "paladin",
  "shaman",
] as const satisfies Mode[];
type Class = (typeof CLASSES)[number];
const isClass = (mode: string): mode is Class =>
  CLASSES.some((name) => name === mode);

const SPECS = ["attack", "defense", "healer"] as const;

const CLASS_COLORS: Record<Class, string> = {
  mage: "§b",
  warrior: "§7",
  paladin: "§e",
  shaman: "§2",
};

const SPEC_COLORS = ["§4", "§7", "§3"];

const { Stat, Selection } = partsFor<Warlords>();

function Overview({ mode }: { mode: Mode }) {
  const { class: chosen } = useStats<Warlords>();

  if (isClass(mode)) {
    return (
      <Sidebar
        selections={
          <Selection
            path={`${mode}.specification`}
            label="stats.spec"
            color="§a"
            format={prettify}
          />
        }
      >
        <Stat path="coins" color="§6" />
        <Stat path={`${mode}.level`} color="§a" />
      </Sidebar>
    );
  }

  return (
    <Sidebar
      selections={
        <>
          <Selection path="class" color="§e" format={prettify} />
          {isClass(chosen) && (
            <Selection
              path={`${chosen}.specification`}
              label="stats.spec"
              color="§a"
              format={prettify}
            />
          )}
        </>
      }
    >
      <Stat path="coins" color="§6" />
    </Sidebar>
  );
}

function Overall() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="wins" color="§a" />
        <Stat path="losses" color="§c" />
        <Stat path="wlr" color="§6" />
        <Stat path="gamesPlayed" color="§e" />
      </StatRow>
      <StatRow>
        <Stat path="kills" color="§a" />
        <Stat path="deaths" color="§c" />
        <Stat path="kdr" color="§6" />
        <Stat path="assists" color="§e" />
      </StatRow>
    </MainTable>
  );
}

function CaptureTheFlag() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="captureTheFlag.wins" color="§a" />
        <Stat path="captureTheFlag.kills" color="§e" />
      </StatRow>
      <StatRow>
        <Stat path="captureTheFlag.flagCaptures" color="§c" />
        <Stat path="captureTheFlag.flagReturns" color="§9" />
      </StatRow>
    </MainTable>
  );
}

function Domination() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="domination.wins" color="§a" />
        <Stat path="domination.kills" color="§e" />
        <Stat path="domination.score" color="§6" />
      </StatRow>
      <StatRow>
        <Stat path="domination.capturePoints" color="§2" />
        <Stat path="domination.defendPoints" color="§b" />
      </StatRow>
    </MainTable>
  );
}

function TeamDeathmatch() {
  return (
    <MainTable>
      <StatRow>
        <Stat path="teamDeathmatch.wins" color="§a" />
        <Stat path="teamDeathmatch.kills" color="§e" />
      </StatRow>
    </MainTable>
  );
}

function SpecTable({
  mode,
  spec,
  name,
}: {
  mode: Class;
  spec: (typeof SPECS)[number];
  name: string;
}) {
  const at = `${mode}.${spec}` as const;

  return (
    <StatTable name={name}>
      <StatRow>
        <Stat path={`${at}.wins`} color="§e" />
        <Stat path={`${at}.damage`} color="§c" />
        <Stat path={`${at}.healing`} color="§a" />
        <Stat path={`${at}.prevent`} color="§b" />
        <Stat path={`${at}.total`} color="§6" glossary="warlordsTotal" />
      </StatRow>
    </StatTable>
  );
}

function ClassPage({ mode }: { mode: Class }) {
  const names = getList(usePage(), mode);

  return (
    <MainTable
      name={`${CLASS_COLORS[mode]}Overall`}
      aside={SPECS.map((spec, index) => (
        <SpecTable
          key={spec}
          mode={mode}
          spec={spec}
          name={`${SPEC_COLORS[index]}${names[index]}`}
        />
      ))}
    >
      <StatRow>
        <Stat path={`${mode}.wins`} color="§e" />
        <Stat path={`${mode}.damage`} color="§c" />
        <Stat path={`${mode}.healing`} color="§a" />
        <Stat path={`${mode}.prevent`} color="§b" />
        <Stat path={`${mode}.total`} color="§6" glossary="warlordsTotal" />
      </StatRow>
    </MainTable>
  );
}

function Page({ mode }: { mode: Mode }) {
  if (isClass(mode)) return <ClassPage mode={mode} />;
  if (mode === "captureTheFlag") return <CaptureTheFlag />;
  if (mode === "domination") return <Domination />;
  if (mode === "teamDeathmatch") return <TeamDeathmatch />;
  return <Overall />;
}

export const WARLORDS_PAGE: StatsGame<Warlords, Mode> = {
  Overview,
  Page,
  level: (warlords) => ({
    key: "wins",
    label: "stats.title",
    current: warlords.titleFormatted,
    natural: warlords.titleFormatted,
    next: warlords.nextTitleFormatted,
    progression: warlords.progression,
    progress: "stats.progression.win",
  }),
  record: (mode) => (mode === "overall" ? "" : mode),
};
