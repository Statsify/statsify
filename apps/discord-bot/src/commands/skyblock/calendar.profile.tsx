/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container, Footer, Table } from "#components";
import { type SkyBlockEvent, getNextEvents, toSkyBlockDate } from "@statsify/skyblock";
import { formatTime } from "@statsify/util";
import { GridRows } from "./components/ItemGrid.js";
import type { Image } from "skia-canvas";
import type { LocalizeFunction } from "@statsify/discord";
import type { MayorView } from "@statsify/skyblock";
import type { User } from "@statsify/schemas";

interface SkyBlockCalendarProfileProps {
  now: number;
  mayor: MayorView;
  background: Image;
  logo: Image;
  user: User | null;
  t: LocalizeFunction;
  title: string;
}

export const SkyBlockCalendarProfile = ({
  now,
  mayor,
  background,
  logo,
  user,
  t,
  title,
}: SkyBlockCalendarProfileProps) => {
  const { year, month, day } = toSkyBlockDate(now);

  const months = [
    t("skyblock.months.earlySpring"),
    t("skyblock.months.spring"),
    t("skyblock.months.lateSpring"),
    t("skyblock.months.earlySummer"),
    t("skyblock.months.summer"),
    t("skyblock.months.lateSummer"),
    t("skyblock.months.earlyAutumn"),
    t("skyblock.months.autumn"),
    t("skyblock.months.lateAutumn"),
    t("skyblock.months.earlyWinter"),
    t("skyblock.months.winter"),
    t("skyblock.months.lateWinter"),
  ];

  const eventNames: Record<SkyBlockEvent, string> = {
    hoppitysHunt: t("skyblock.events.hoppitysHunt"),
    electionOver: t("skyblock.events.electionOver"),
    travelingZoo: t("skyblock.events.travelingZoo"),
    electionOpens: t("skyblock.events.electionOpens"),
    harvestFeast: t("skyblock.events.harvestFeast"),
    spookyFestival: t("skyblock.events.spookyFestival"),
    seasonOfJerry: t("skyblock.events.seasonOfJerry"),
    newYear: t("skyblock.events.newYear"),
    spookyFishing: t("skyblock.events.spookyFishing"),
    jerrysWorkshop: t("skyblock.events.jerrysWorkshop"),
    darkAuction: t("skyblock.events.darkAuction"),
    jacobsContest: t("skyblock.events.jacobsContest"),
    cult: t("skyblock.events.cult"),
    bankInterest: t("skyblock.events.bankInterest"),
    yearOfTheSeal: t("skyblock.events.yearOfTheSeal"),
    yearOfThePig: t("skyblock.events.yearOfThePig"),
    yearOfTheWitch: t("skyblock.events.yearOfTheWitch"),
    century: t("skyblock.events.century"),
    fishingFestival: t("skyblock.events.fishingFestival"),
    miningFiesta: t("skyblock.events.miningFiesta"),
    mythologicalRitual: t("skyblock.events.mythologicalRitual"),
    carnival: t("skyblock.events.carnival"),
  };

  const perks = [
    ...mayor.mayor.perks.map((name) => ({ name, holder: mayor.mayor.name })),
    ...(mayor.minister ? [{ name: mayor.minister.perk, holder: mayor.minister.name }] : []),
  ];

  const events = getNextEvents(now, mayor).map(({ key, start, end }) => {
    const on = start <= now;
    const time = formatTime((on ? end : start) - now, { entries: 2 });
    return (
      <Table.td
        title={eventNames[key]}
        value={t(on ? "skyblock.endsIn" : "skyblock.startsIn", { time })}
        color={on ? "§a" : "§e"}
        size="small"
      />
    );
  });

  return (
    <Container background={background}>
      <box width="100%" direction="column">
        <text>{`§^3^${title}`}</text>
        <text>{`§e${months[month]} ${t(day)}§7, ${t("skyblock.year", { year })}`}</text>
      </box>
      <Table.table>
        <Table.ts title={`§b${t("skyblock.upcomingEvents")}`}>
          <GridRows columns={3}>{events}</GridRows>
        </Table.ts>
        <Table.ts title={`§6${t("skyblock.mayorPerks")}`}>
          {perks.map(({ name, holder }) => (
            <Table.tr>
              <Table.td title={`§e${name}`} value={`§7${holder}`} color="§7" size="small" />
            </Table.tr>
          ))}
        </Table.ts>
      </Table.table>
      <Footer logo={logo} user={user} />
    </Container>
  );
};
