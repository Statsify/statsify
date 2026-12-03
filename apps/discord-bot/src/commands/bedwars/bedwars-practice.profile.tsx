/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  Container,
  Footer,
  Header,
  type SidebarItem,
  Table,
} from "#components";
import {
  type BedWarsModes,
  FormattedGame,
  type GameMode,
} from "@statsify/schemas";
import { formatRaceTime } from "@statsify/util";
import type { BaseProfileProps } from "#commands/base.hypixel-command";

interface BedWarsPracticeProfileProps extends BaseProfileProps {
  mode: GameMode<BedWarsModes>;
}

export const BedWarsPracticeProfile = ({
  skin,
  player,
  background,
  logo,
  user,
  badge,
  mode,
  t,
  time,
}: BedWarsPracticeProfileProps) => {
  const { practice } = player.stats.bedwars;

  const sidebar: SidebarItem[] = [
    [t("stats.successes"), t(practice.overall.successes), "§a"],
    [t("stats.fails"), t(practice.overall.fails), "§c"],
    [t("stats.successRate"), `${t(practice.overall.successRate)}%`, "§6"],
    [t("stats.blocksPlaced"), t(practice.blocksPlaced), "§e"],
  ];

  const practiceModes = [
    [
      { field: "bridging", title: t("stats.bridging") },
      { field: "fireballJumping", title: t("stats.fireballJumping") },
    ],
    [
      { field: "mlg", title: t("stats.mlg") },
      { field: "pearlClutching", title: t("stats.pearlClutching") },
    ],
  ] as const;

  const bridgingRecords = [
    [
      { field: "straightShort", title: t("stats.straightShort") },
      { field: "straightMedium", title: t("stats.straightMedium") },
      { field: "straightLong", title: t("stats.straightLong") },
    ],
    [
      { field: "diagonalShort", title: t("stats.diagonalShort") },
      { field: "diagonalMedium", title: t("stats.diagonalMedium") },
      { field: "diagonalLong", title: t("stats.diagonalLong") },
    ],
  ] as const;

  return (
    <Container background={background}>
      <Header
        skin={skin}
        name={player.prefixName}
        badge={badge}
        sidebar={sidebar}
        title={`§l${FormattedGame.BEDWARS} §f${mode.formatted}`}
        time={time}
      />
      <Table.table>
        <>
          {practiceModes.map((row) => (
            <Table.tr>
              {row.map(({ field, title }) => (
                <Table.ts title={`§6${title}`}>
                  <Table.tr>
                    <Table.td
                      title={t("stats.successes")}
                      value={t(practice[field].successes)}
                      color="§a"
                      size="small"
                    />
                    <Table.td
                      title={t("stats.fails")}
                      value={t(practice[field].fails)}
                      color="§c"
                      size="small"
                    />
                    <Table.td
                      title={t("stats.successRate")}
                      value={`${t(practice[field].successRate)}%`}
                      color="§6"
                      size="small"
                    />
                  </Table.tr>
                </Table.ts>
              ))}
            </Table.tr>
          ))}
        </>
        <Table.ts title={`§6${t("stats.bridgingRecords")}`}>
          {bridgingRecords.map((row) => (
            <Table.tr>
              {row.map(({ field, title }) => (
                <Table.td
                  title={title}
                  value={
                    practice.bridgingRecords[field] === 0
                      ? `§7${t("stats.notAvailable")}`
                      : formatRaceTime(practice.bridgingRecords[field])
                  }
                  color={field.startsWith("straight") ? "§e" : "§d"}
                  size="small"
                />
              ))}
            </Table.tr>
          ))}
        </Table.ts>
      </Table.table>
      <Footer logo={logo} user={user} />
    </Container>
  );
};
