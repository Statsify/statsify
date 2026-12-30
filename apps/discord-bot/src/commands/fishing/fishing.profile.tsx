/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container, Footer, Header, Multiline, type SidebarItem, Table } from "#components";
import {
  FISHING_CATCH_TYPES,
  FISHING_ENVIRONMENTS,
  FISHING_MYTHICAL_FISH,
  FISHING_SPECIAL_FISH,
  type Fishing,
  type FishingEnvironment,
  FormattedGame,
} from "@statsify/schemas";
import { arrayGroup, prettify } from "@statsify/util";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import type { LocalizeFunction } from "@statsify/discord";
import { ratio } from "@statsify/math";

export const FISHING_PAGES = ["overview", "mythicals"] as const;

export type FishingPage = (typeof FISHING_PAGES)[number];

const CATCH_TYPE_COLORS = {
  fish: "§e",
  junk: "§c",
  treasure: "§a",
  plant: "§2",
  creature: "§b",
  mythical: "§6",
} as const;

const ENVIRONMENT_COLORS = {
  water: "§9",
  lava: "§c",
  ice: "§b",
} as const;

const rodName = (id: string) => prettify(id.replace(/^fishing_rod_|_fishing_rod$/, ""));
const hookTrailName = (id: string) => prettify(id.replace("mainlobby_fishing_", ""));

interface FishingProfileProps extends BaseProfileProps {
  page: FishingPage;
}

interface FishingLabels {
  catchTypes: Record<keyof typeof CATCH_TYPE_COLORS, string>;
  environments: Record<FishingEnvironment, string>;
}

interface PageProps {
  t: LocalizeFunction;
  labels: FishingLabels;
  fishing: Fishing;
}

const Overview = ({ t, labels, fishing }: PageProps) => {
  const enchants = [
    { field: "luck", title: t("stats.fishing.enchants.luck"), color: "§e" },
    { field: "lure", title: t("stats.fishing.enchants.lure"), color: "§e" },
    { field: "mythicalHook", title: t("stats.fishing.enchants.mythicalHook"), color: "§d" },
    { field: "collector", title: t("stats.fishing.enchants.collector"), color: "§a" },
    { field: "dumpsterDiver", title: t("stats.fishing.enchants.dumpsterDiver"), color: "§7" },
    { field: "vulcansBlessing", title: t("stats.fishing.enchants.vulcansBlessing"), color: "§c" },
    { field: "neptunesFury", title: t("stats.fishing.enchants.neptunesFury"), color: "§b" },
    { field: "herbivore", title: t("stats.fishing.enchants.herbivore"), color: "§2" },
  ] as const;

  return (
    <Table.table>
      <Table.ts title={`§b${t("stats.fishing.lifetimeCatches")}`}>
        {arrayGroup([...FISHING_CATCH_TYPES, "mythical" as const], 3).map((types) => (
          <Table.tr>
            {types.map((type) => (
              <Table.td
                title={labels.catchTypes[type]}
                value={t(fishing[type])}
                color={CATCH_TYPE_COLORS[type]}
              />
            ))}
          </Table.tr>
        ))}
      </Table.ts>
      <Table.ts title={`§b${t("stats.fishing.environmentBreakdown")}`}>
        {FISHING_ENVIRONMENTS.map((environment) => {
          const name = labels.environments[environment];
          const stats = fishing[environment];

          return (
            <Table.tr>
              <Table.td
                title={`${name} ${labels.catchTypes.fish}`}
                value={t(stats.fish)}
                color={CATCH_TYPE_COLORS.fish}
              />
              <Table.td
                title={`${name} ${labels.catchTypes.junk}`}
                value={t(stats.junk)}
                color={CATCH_TYPE_COLORS.junk}
              />
              <Table.td
                title={`${name} ${t("stats.total")}`}
                value={t(stats.total)}
                color={ENVIRONMENT_COLORS[environment]}
              />
            </Table.tr>
          );
        })}
      </Table.ts>
      <Table.ts title={`§b${t("stats.fishing.rodPerks")}`}>
        {arrayGroup([...enchants], 3).map((row) => (
          <Table.tr>
            {row.map(({ field, title, color }) => (
              <Table.td title={title} value={t(fishing.enchants[field])} color={color} />
            ))}
          </Table.tr>
        ))}
      </Table.ts>
      <Table.ts title={`§b${t("stats.fishing.fireproofing.title")}`}>
        <Table.tr>
          <Table.td
            title={t("stats.fishing.fireproofing.scales")}
            value={t(fishing.fireproofing.scales)}
            color="§e"
          />
          <Table.td
            title={t("stats.fishing.fireproofing.sealant")}
            value={t(fishing.fireproofing.sealant)}
            color="§a"
          />
          <Table.td
            title={t("stats.fishing.fireproofing.flame")}
            value={t(fishing.fireproofing.flame)}
            color="§c"
          />
        </Table.tr>
      </Table.ts>
    </Table.table>
  );
};

const Mythicals = ({ t, fishing }: PageProps) => {
  const rarities = {
    common: t("stats.fishing.rarities.common"),
    uncommon: t("stats.fishing.rarities.uncommon"),
    rare: t("stats.fishing.rarities.rare"),
    ultra_rare: t("stats.fishing.rarities.ultra_rare"),
  };

  return (
    <Table.table>
      {arrayGroup([...FISHING_MYTHICAL_FISH], 3).map((row) => (
        <Table.tr>
          {row.map((mythical) => {
            const catches = fishing.mythicals[mythical.id];
            const weight = fishing.mythicalWeights[mythical.id];
            const maxed = "maxWeight" in mythical && weight >= mythical.maxWeight;

            return (
              <Table.ts title={`§d${mythical.name}`}>
                <box width="100%" direction="column" padding={{ left: 8, right: 8 }}>
                  <Multiline>
                    {[
                      `§7${t("stats.fishing.rarity")}: §b${rarities[mythical.rarity]}`,
                      `§7${t("stats.fishing.catches")}: §6${t(catches)}`,
                      `§7${t("stats.fishing.share")}: §6${t(ratio(catches, fishing.mythical, 100))}%`,
                      ...(weight
                        ? [
                            `§7${t("stats.fishing.maxWeight")}: §6${t(weight)}kg${maxed ? ` §a${t("stats.fishing.maxed")}` : ""}`,
                          ]
                        : []),
                    ].join("\n")}
                  </Multiline>
                </box>
              </Table.ts>
            );
          })}
        </Table.tr>
      ))}
    </Table.table>
  );
};

const PAGE_CONTENT: Record<FishingPage, (props: PageProps) => JSX.Element> = {
  overview: Overview,
  mythicals: Mythicals,
};

export const FishingProfile = ({
  skin,
  player,
  background,
  logo,
  user,
  badge,
  t,
  time,
  page,
}: FishingProfileProps) => {
  const { fishing } = player.stats.general;

  const labels: FishingLabels = {
    catchTypes: {
      fish: t("stats.fishing.catchTypes.fish"),
      junk: t("stats.fishing.catchTypes.junk"),
      treasure: t("stats.fishing.catchTypes.treasure"),
      plant: t("stats.fishing.catchTypes.plant"),
      creature: t("stats.fishing.catchTypes.creature"),
      mythical: t("stats.fishing.catchTypes.mythical"),
    },
    environments: {
      water: t("stats.fishing.environments.water"),
      lava: t("stats.fishing.environments.lava"),
      ice: t("stats.fishing.environments.ice"),
    },
  };

  const titles: Record<FishingPage, string> = {
    overview: t("stats.fishing.overviewTitle"),
    mythicals: t("stats.fishing.pages.mythicals"),
  };

  const sidebar: SidebarItem[] = [
    [t("stats.fishing.totalCatches"), t(fishing.totalCatches), "§b"],
    [labels.catchTypes.mythical, t(fishing.mythical), "§6"],
    [
      t("stats.fishing.specialFish"),
      `${t(fishing.special)}/${t(FISHING_SPECIAL_FISH.length)}`,
      "§d",
    ],
  ];

  if (fishing.activeRod)
    sidebar.push([t("stats.fishing.activeRod"), rodName(fishing.activeRod), "§a"]);
  if (fishing.activeHookTrail)
    sidebar.push([t("stats.fishing.activeTrail"), hookTrailName(fishing.activeHookTrail), "§6"]);

  const Content = PAGE_CONTENT[page];

  return (
    <Container background={background}>
      <Header
        skin={skin}
        name={player.prefixName}
        badge={badge}
        sidebar={sidebar}
        title={`§l${FormattedGame.FISHING} §f${titles[page]}`}
        description={`§7${t("stats.fishing.page", { page: t(FISHING_PAGES.indexOf(page) + 1), pages: t(FISHING_PAGES.length) })}`}
        time={time}
      />
      <Content t={t} labels={labels} fishing={fishing} />
      <Footer logo={logo} user={user} />
    </Container>
  );
};
