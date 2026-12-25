/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { MayorView } from "./election.ts";

// Early Spring 1 of year 1 began on 2019-06-11 at 17:55 UTC.
const EPOCH = 1_560_275_700_000;
const DAY_LENGTH = 20 * 60_000;
const MONTH_DAYS = 31;
const YEAR_DAYS = 12 * MONTH_DAYS;

interface SkyBlockDate {
  year: number;
  // Months count from 0, Early Spring, and days from 1.
  month: number;
  day: number;
}

export const toSkyBlockDate = (time: number): SkyBlockDate => {
  const days = Math.floor((time - EPOCH) / DAY_LENGTH);
  return {
    year: Math.floor(days / YEAR_DAYS) + 1,
    month: Math.floor((days % YEAR_DAYS) / MONTH_DAYS),
    day: (days % MONTH_DAYS) + 1,
  };
};

const getDayStart = ({ year, month, day }: SkyBlockDate) =>
  EPOCH + ((year - 1) * YEAR_DAYS + month * MONTH_DAYS + day - 1) * DAY_LENGTH;

const ELECTION_END = { month: 2, day: 27 } as const;

const EVENTS = [
  { key: "hoppitysHunt", month: 0, day: 1, days: 93 },
  { key: "electionOver", ...ELECTION_END, days: 0 },
  { key: "travelingZoo", month: 3, day: 1, days: 3 },
  { key: "electionOpens", month: 5, day: 27, days: 0 },
  { key: "harvestFeast", month: 6, day: 1, days: 93 },
  { key: "spookyFishing", month: 7, day: 26, days: 9 },
  { key: "spookyFestival", month: 7, day: 29, days: 3 },
  { key: "travelingZoo", month: 9, day: 1, days: 3 },
  { key: "jerrysWorkshop", month: 11, day: 1, days: 31 },
  { key: "seasonOfJerry", month: 11, day: 24, days: 3 },
  { key: "newYear", month: 11, day: 29, days: 3 },
] as const;

// A cycle starts `at` days into each `every` days, counted from the epoch.
interface Cycle {
  every: number;
  at: readonly number[];
  days: number;
}

const getYearCycle = (year: number, every: number): Cycle => ({
  every: every * YEAR_DAYS,
  at: [((year - 1) % every) * YEAR_DAYS],
  days: YEAR_DAYS,
});

const CYCLES = [
  { key: "darkAuction", every: 3, at: [0], days: 0 },
  { key: "jacobsContest", every: 3, at: [1], days: 1 },
  { key: "cult", every: MONTH_DAYS, at: [6, 13, 20, 27], days: 0.25 },
  { key: "bankInterest", every: 3 * MONTH_DAYS, at: [0], days: 0 },
  { key: "yearOfTheSeal", ...getYearCycle(402, 12) },
  { key: "yearOfThePig", ...getYearCycle(407, 12) },
  { key: "yearOfTheWitch", ...getYearCycle(476, 12) },
  { key: "century", ...getYearCycle(100, 100) },
] as const satisfies readonly (Cycle & { key: string })[];

const getDayOfYear = (month: number, day: number) => month * MONTH_DAYS + day - 1;

const TERM: Cycle = {
  every: YEAR_DAYS,
  at: [getDayOfYear(ELECTION_END.month, ELECTION_END.day)],
  days: YEAR_DAYS,
};

const PERK_EVENTS = [
  { perk: "Fishing Festival", key: "fishingFestival", every: MONTH_DAYS, at: [0], days: 3 },
  { perk: "Mining Fiesta", key: "miningFiesta", ...TERM },
  { perk: "Mythological Ritual", key: "mythologicalRitual", ...TERM },
  { perk: "Chivalrous Carnival", key: "carnival", ...TERM },
] as const satisfies readonly (Cycle & { perk: string; key: string })[];

export type SkyBlockEvent =
  | (typeof EVENTS)[number]["key"]
  | (typeof CYCLES)[number]["key"]
  | (typeof PERK_EVENTS)[number]["key"];

interface EventTime {
  key: SkyBlockEvent;
  start: number;
  end: number;
}

// A term runs from its election's end, and undefined means it's over.
export function getTerm(mayor: MayorView, time: number) {
  const start = getDayStart({ year: mayor.term, ...ELECTION_END });
  const end = start + YEAR_DAYS * DAY_LENGTH;
  return end > time ? { start, end } : undefined;
}

const getPerks = ({ mayor, minister }: MayorView) =>
  minister ? [...mayor.perks, minister.perk] : mayor.perks;

// A run that's on now counts as the next one.
function getNextRun({ every, at, days }: Cycle, time: number) {
  const now = (time - EPOCH) / DAY_LENGTH;
  const starts = at.map(
    (offset) => offset + every * (Math.floor((now - offset - days) / every) + 1)
  );
  const start = Math.min(...starts);

  return { start: EPOCH + start * DAY_LENGTH, end: EPOCH + (start + days) * DAY_LENGTH };
}

export function getNextEvents(time: number, mayor: MayorView): EventTime[] {
  const yearEnd = time + YEAR_DAYS * DAY_LENGTH;
  const term = getTerm(mayor, time);
  const perks = term ? getPerks(mayor) : [];
  const events: EventTime[] = [];

  for (const { key, month, day, days } of EVENTS) {
    const yearly = { every: YEAR_DAYS, at: [getDayOfYear(month, day)], days };
    // Finnegan's Grand Feast perk runs the Harvest Feast for his whole term.
    const runsAllTerm = key === "harvestFeast" && perks.includes("Grand Feast");

    events.push({ key, ...getNextRun(runsAllTerm ? TERM : yearly, time) });
  }

  for (const cycle of CYCLES) {
    const run = getNextRun(cycle, time);

    if (run.start < yearEnd) events.push({ key: cycle.key, ...run });
  }

  for (const event of PERK_EVENTS) {
    if (!term || !perks.includes(event.perk)) continue;

    const run = getNextRun(event, time);

    if (run.start < term.end) events.push({ key: event.key, ...run });
  }

  return events.toSorted((a, b) => a.start - b.start);
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  const diana = { mayor: { name: "Diana", perks: [] }, term: 9 };
  const findAt = (key: SkyBlockEvent, time: number, mayor: MayorView = diana) =>
    getNextEvents(time, mayor).find((event) => event.key === key)?.start;

  suite("toSkyBlockDate", () => {
    it("should count 20-minute days, 31-day months and 12-month years", () => {
      expect(toSkyBlockDate(EPOCH)).toEqual({ year: 1, month: 0, day: 1 });
      expect(toSkyBlockDate(EPOCH + 31 * DAY_LENGTH - 1)).toEqual({
        year: 1,
        month: 0,
        day: 31,
      });
      expect(toSkyBlockDate(EPOCH + YEAR_DAYS * DAY_LENGTH)).toEqual({
        year: 2,
        month: 0,
        day: 1,
      });
      expect(toSkyBlockDate(1_794_105_965_338)).toEqual({
        year: 524,
        month: 9,
        day: 24,
      });
    });
  });

  suite("getNextEvents", () => {
    const zoo = getDayStart({ year: 10, month: 3, day: 2 });
    const findStart = (key: SkyBlockEvent) =>
      getNextEvents(zoo, diana).find((event) => event.key === key)?.start;

    it("should put an event on now first", () => {
      const [first] = getNextEvents(zoo, diana);
      expect(first).toEqual({
        key: "travelingZoo",
        start: getDayStart({ year: 10, month: 3, day: 1 }),
        end: getDayStart({ year: 10, month: 3, day: 4 }),
      });
    });

    it("should move a past event to next year", () => {
      expect(findStart("newYear")).toBe(getDayStart({ year: 10, month: 11, day: 29 }));
      expect(findStart("electionOver")).toBe(getDayStart({ year: 11, month: 2, day: 27 }));
    });

    it("should list next year's election once this one has opened", () => {
      const opening = getDayStart({ year: 10, month: 5, day: 27 });
      const election = getNextEvents(opening, diana).find(({ key }) => key === "electionOpens");
      expect(election?.start).toBe(getDayStart({ year: 11, month: 5, day: 27 }));
    });

    it("should run the Harvest Feast through a Grand Feast term only", () => {
      const finnegan = {
        mayor: {
          name: "Finnegan",
          perks: ["Grand Feast"],
        },
        term: 9,
      };
      const getFeast = (time: number) =>
        getNextEvents(time, finnegan).find(({ key }) => key === "harvestFeast");

      expect(getFeast(getDayStart({ year: 10, month: 0, day: 5 }))).toEqual({
        key: "harvestFeast",
        start: getDayStart({ year: 9, month: 2, day: 27 }),
        end: getDayStart({ year: 10, month: 2, day: 27 }),
      });
      expect(getFeast(getDayStart({ year: 10, month: 3, day: 1 }))?.start).toBe(
        getDayStart({ year: 10, month: 6, day: 1 })
      );
    });

    it("should repeat the other cycles and list a 12-year event within a year of it", () => {
      const spring8 = getDayStart({ year: 10, month: 0, day: 8 });
      const marina = {
        mayor: {
          name: "Marina",
          perks: ["Fishing Festival"],
        },
        term: 9,
      };
      expect(findAt("darkAuction", spring8)).toBe(getDayStart({ year: 10, month: 0, day: 10 }));
      expect(findAt("cult", spring8)).toBe(getDayStart({ year: 10, month: 0, day: 14 }));
      expect(findAt("fishingFestival", spring8, marina)).toBe(
        getDayStart({ year: 10, month: 1, day: 1 })
      );
      expect(
        findAt("fishingFestival", getDayStart({ year: 10, month: 2, day: 5 }), marina)
      ).toBeUndefined();
      expect(findAt("yearOfTheSeal", getDayStart({ year: 401, month: 1, day: 1 }))).toBe(
        getDayStart({ year: 402, month: 0, day: 1 })
      );
      expect(
        findAt("yearOfTheSeal", getDayStart({ year: 400, month: 11, day: 31 }))
      ).toBeUndefined();
    });
  });
}
