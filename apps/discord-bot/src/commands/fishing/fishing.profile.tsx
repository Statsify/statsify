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
  FISHING_EVENTS,
  FISHING_HOOK_TRAILS,
  FISHING_ITEMS,
  FISHING_MYTHICAL_FISH,
  FISHING_RODS,
  FISHING_SPECIAL_FISH,
  type Fishing,
  type FishingCatchType,
  type FishingEnvironment,
  type FishingEnvironmentStats,
  type FishingEvent,
  type FishingRod,
  type FishingSeasonalYear,
  FormattedGame,
} from "@statsify/schemas";
import { add, ratio } from "@statsify/math";
import { arrayGroup, prettify } from "@statsify/util";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import { EVENT_COLORS } from "#commands/events/event-colors";
import type { LocalizeFunction } from "@statsify/discord";

export const FISHING_PAGES = [
  "overview",
  "mythicals",
  "specialsOne",
  "specialsTwo",
  "collections",
  "catchesOne",
  "catchesTwo",
  "environments",
  "seasonal",
  "yearly",
] as const;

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

const DEFAULT_ROD: FishingRod = "fishing_rod_3000";
const SPECIALS_PER_PAGE = 24;

const rodName = (id: string) => prettify(id.replace(/^fishing_rod_|_fishing_rod$/, ""));
const hookTrailName = (id: string) => prettify(id.replace("mainlobby_fishing_", ""));
const isRodUnlocked = (fishing: Fishing, id: FishingRod) => id === DEFAULT_ROD || fishing.rods[id];

interface FishingProfileProps extends BaseProfileProps {
  page: FishingPage;
  pageNumber: number;
  pageCount: number;
  seasonalYears: FishingSeasonalYear[];
}

interface FishingLabels {
  catchTypes: Record<keyof typeof CATCH_TYPE_COLORS, string>;
  environments: Record<FishingEnvironment, string>;
  events: Record<FishingEvent, string>;
}

interface PageProps {
  t: LocalizeFunction;
  labels: FishingLabels;
  fishing: Fishing;
  seasonalYears: FishingSeasonalYear[];
}

interface CollectionItem {
  name: string;
  unlocked: boolean;
  active?: boolean;
  source?: string;
  detail?: string;
}

const CollectionTable = ({
  t,
  items,
  columns,
}: {
  t: LocalizeFunction;
  items: CollectionItem[];
  columns: number;
}) => (
  <Table.table>
    {arrayGroup(items, columns).map((row) => (
      <Table.tr>
        {row.map((item) => {
          const color = item.unlocked ? "§a" : "§c";
          const status = t(item.unlocked ? "stats.fishing.unlocked" : "stats.fishing.locked");

          return (
            <box width="100%" direction="column" padding={{ left: 8, right: 8, top: 4, bottom: 4 }}>
              <text>
                §l{color}
                {item.active ? "§n" : ""}
                {item.name}
              </text>
              <text>
                {color}
                {status}
                {item.source ? ` §7- ${item.source}` : ""}
              </text>
              {item.detail ? <text>{item.detail}</text> : <></>}
            </box>
          );
        })}
      </Table.tr>
    ))}
  </Table.table>
);

const eventStats = (years: FishingSeasonalYear[], events: FishingEvent[]) =>
  years.flatMap((year) =>
    events.flatMap((event) => FISHING_ENVIRONMENTS.map((environment) => year[event][environment]))
  );

const eventTotal = (years: FishingSeasonalYear[], event: FishingEvent) =>
  add(...years.map((year) => year[event].total));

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

const Specials = ({
  t,
  labels,
  fishing,
  specialFish,
}: PageProps & { specialFish: (typeof FISHING_SPECIAL_FISH)[number][] }) => {
  const sources = {
    ...labels.events,
    anytime: t("stats.fishing.sources.anytime"),
    fishingFriday: t("stats.fishing.sources.fishingFriday"),
    denseVegetation: t("stats.fishing.sources.denseVegetation"),
  };

  const items = specialFish.map((fish) => ({
    name: prettify(fish.id),
    unlocked: fishing.specialFish[fish.id],
    source: sources[fish.source],
    detail: `§7${t("stats.fishing.foundIn")}: ${ENVIRONMENT_COLORS[fish.environment]}${labels.environments[fish.environment]}`,
  }));

  return <CollectionTable t={t} items={items} columns={3} />;
};

const Collections = ({ t, fishing }: PageProps) => {
  const rodRequirements: Record<FishingRod, string> = {
    fishing_rod_3000: t("stats.fishing.rodRequirements.fishing_rod_3000"),
    inaugural_ice_fishing_rod: t("stats.fishing.rodRequirements.inaugural_ice_fishing_rod"),
    fishing_rod_springtime: t("stats.fishing.rodRequirements.fishing_rod_springtime"),
    fishing_rod_haunted: t("stats.fishing.rodRequirements.fishing_rod_haunted"),
    fishing_rod_festive: t("stats.fishing.rodRequirements.fishing_rod_festive"),
    fishing_rod_solar: t("stats.fishing.rodRequirements.fishing_rod_solar"),
    fishing_rod_overgrown: t("stats.fishing.rodRequirements.fishing_rod_overgrown"),
    fishing_rod_zoologist: t("stats.fishing.rodRequirements.fishing_rod_zoologist"),
  };

  return (
    <Table.table>
      <Table.ts title={`§b${t("stats.fishing.fishingRods")}`}>
        <CollectionTable
          t={t}
          columns={2}
          items={FISHING_RODS.map((id) => ({
            name: rodName(id),
            unlocked: isRodUnlocked(fishing, id),
            active: fishing.activeRod === id,
            detail: `§7${rodRequirements[id]}`,
          }))}
        />
      </Table.ts>
      <Table.ts title={`§b${t("stats.fishing.hookTrails")}`}>
        <CollectionTable
          t={t}
          columns={4}
          items={FISHING_HOOK_TRAILS.map((id) => ({
            name: hookTrailName(id),
            unlocked: fishing.hookTrails[id],
            active: fishing.activeHookTrail === id,
          }))}
        />
      </Table.ts>
    </Table.table>
  );
};

const CatchSection = ({
  t,
  labels,
  fishing,
  type,
}: {
  t: LocalizeFunction;
  labels: FishingLabels;
  fishing: Fishing;
  type: FishingCatchType;
}) => {
  const catches: Record<string, number> = fishing.catches[type];
  const color = CATCH_TYPE_COLORS[type];

  return (
    <Table.ts title={`§b${labels.catchTypes[type]} §7- ${color}${t(fishing[type])}`}>
      {arrayGroup([...FISHING_ITEMS[type]], 3).map((row) => (
        <Table.tr>
          {row.map((id) => (
            <Table.td title={prettify(id)} value={t(catches[id])} color={color} size="inline" />
          ))}
        </Table.tr>
      ))}
    </Table.ts>
  );
};

const Catches = ({ t, labels, fishing, types }: PageProps & { types: FishingCatchType[] }) => (
  <Table.table>
    {types.map((type) => (
      <CatchSection t={t} labels={labels} fishing={fishing} type={type} />
    ))}
  </Table.table>
);

const Environments = ({ t, labels, fishing }: PageProps) => (
  <Table.table>
    <Table.ts title={`§b${t("stats.fishing.environmentDetails")}`}>
      {FISHING_ENVIRONMENTS.map((environment) => {
        const name = labels.environments[environment];

        return (
          <Table.tr>
            {(["treasure", "plant", "creature"] as const).map((type) => (
              <Table.td
                title={`${name} ${labels.catchTypes[type]}`}
                value={t(fishing[environment][type])}
                color={CATCH_TYPE_COLORS[type]}
              />
            ))}
          </Table.tr>
        );
      })}
    </Table.ts>
  </Table.table>
);

interface CatchTypeRowProps {
  t: LocalizeFunction;
  labels: FishingLabels;
  stats: FishingEnvironmentStats[];
  types: (keyof typeof CATCH_TYPE_COLORS)[];
}

const CatchTypeRow = ({ t, labels, stats, types }: CatchTypeRowProps) => (
  <Table.tr>
    {types.map((type) => (
      <Table.td
        title={labels.catchTypes[type]}
        value={t(add(...stats.map((environment) => environment[type])))}
        color={CATCH_TYPE_COLORS[type]}
      />
    ))}
  </Table.tr>
);

const Seasonal = ({ t, labels, fishing }: PageProps) => (
  <Table.table>
    {[
      <Table.ts title={`§b${t("stats.fishing.seasonalCatchTypes")}`}>
        <CatchTypeRow
          t={t}
          labels={labels}
          stats={eventStats(fishing.seasonal, [...FISHING_EVENTS])}
          types={[...FISHING_CATCH_TYPES]}
        />
      </Table.ts>,
      ...arrayGroup([...FISHING_EVENTS], 2).map((events) => (
        <Table.tr>
          {events.map((event) => {
            const stats = eventStats(fishing.seasonal, [event]);
            return (
              <Table.ts
                title={`${EVENT_COLORS[event]}${labels.events[event]} §7- §f${t(eventTotal(fishing.seasonal, event))}`}
              >
                <CatchTypeRow
                  t={t}
                  labels={labels}
                  stats={stats}
                  types={["fish", "junk", "treasure"]}
                />
                <CatchTypeRow
                  t={t}
                  labels={labels}
                  stats={stats}
                  types={["plant", "creature", "mythical"]}
                />
              </Table.ts>
            );
          })}
        </Table.tr>
      )),
    ]}
  </Table.table>
);

const Yearly = ({ t, labels, fishing, seasonalYears }: PageProps) => {
  const total = add(...fishing.seasonal.map((year) => year.total));

  return (
    <Table.table>
      {[
        <Table.ts title={`§b${t("stats.fishing.allTimeSeasonal")} §7- §f${t(total)}`}>
          <Table.tr>
            {FISHING_EVENTS.map((event) => (
              <Table.td
                title={labels.events[event]}
                value={t(eventTotal(fishing.seasonal, event))}
                color={EVENT_COLORS[event]}
              />
            ))}
          </Table.tr>
        </Table.ts>,
        ...seasonalYears.map((year) => (
          <Table.ts title={`§b§l${year.year} §r§7- §f${t(year.total)}`}>
            <Table.tr>
              {FISHING_EVENTS.map((event) => (
                <Table.td
                  title={labels.events[event]}
                  value={t(year[event].total)}
                  color={EVENT_COLORS[event]}
                />
              ))}
            </Table.tr>
            <Table.tr>
              {[
                ...FISHING_ENVIRONMENTS.map((environment) => (
                  <Table.td
                    title={labels.environments[environment]}
                    value={t(add(...FISHING_EVENTS.map((event) => year[event][environment].total)))}
                    color={ENVIRONMENT_COLORS[environment]}
                  />
                )),
                <Table.td
                  title={labels.catchTypes.mythical}
                  value={t(
                    add(
                      ...eventStats([year], [...FISHING_EVENTS]).map(
                        (environment) => environment.mythical
                      )
                    )
                  )}
                  color={CATCH_TYPE_COLORS.mythical}
                />,
              ]}
            </Table.tr>
          </Table.ts>
        )),
      ]}
    </Table.table>
  );
};

const PAGE_CONTENT: Record<FishingPage, (props: PageProps) => JSX.Element> = {
  overview: Overview,
  mythicals: Mythicals,
  specialsOne: (props) => (
    <Specials {...props} specialFish={FISHING_SPECIAL_FISH.slice(0, SPECIALS_PER_PAGE)} />
  ),
  specialsTwo: (props) => (
    <Specials {...props} specialFish={FISHING_SPECIAL_FISH.slice(SPECIALS_PER_PAGE)} />
  ),
  collections: Collections,
  catchesOne: (props) => <Catches {...props} types={["fish", "plant", "creature"]} />,
  catchesTwo: (props) => <Catches {...props} types={["treasure", "junk"]} />,
  environments: Environments,
  seasonal: Seasonal,
  yearly: Yearly,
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
  pageNumber,
  pageCount,
  seasonalYears,
}: FishingProfileProps) => {
  const { fishing } = player.stats.general;
  const unlockedRods = FISHING_RODS.filter((id) => isRodUnlocked(fishing, id)).length;
  const unlockedHookTrails = FISHING_HOOK_TRAILS.filter((id) => fishing.hookTrails[id]).length;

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
    events: {
      halloween: t("stats.fishing.events.halloween"),
      christmas: t("stats.fishing.events.christmas"),
      easter: t("stats.fishing.events.easter"),
      summer: t("stats.fishing.events.summer"),
    },
  };

  const titles: Record<FishingPage, string> = {
    overview: t("stats.fishing.overviewTitle"),
    mythicals: t("stats.fishing.pages.mythicals"),
    specialsOne: t("stats.fishing.specialFish"),
    specialsTwo: t("stats.fishing.specialFish"),
    collections: t("stats.fishing.pages.collections"),
    catchesOne: t("stats.fishing.catches"),
    catchesTwo: t("stats.fishing.catches"),
    environments: t("stats.fishing.pages.environments"),
    seasonal: t("stats.fishing.pages.seasonal"),
    yearly: t("stats.fishing.pages.yearly"),
  };

  const sidebar: SidebarItem[] = [
    [t("stats.fishing.totalCatches"), t(fishing.totalCatches), "§b"],
    [labels.catchTypes.mythical, t(fishing.mythical), "§6"],
    [
      t("stats.fishing.specialFish"),
      `${t(fishing.special)}/${t(FISHING_SPECIAL_FISH.length)}`,
      "§d",
    ],
    [t("stats.fishing.rods"), `${t(unlockedRods)}/${t(FISHING_RODS.length)}`, "§a"],
    [
      t("stats.fishing.hookTrails"),
      `${t(unlockedHookTrails)}/${t(FISHING_HOOK_TRAILS.length)}`,
      "§6",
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
        description={`§7${t("stats.fishing.page", { page: t(pageNumber + 1), pages: t(pageCount) })}`}
        time={time}
      />
      <Content t={t} labels={labels} fishing={fishing} seasonalYears={seasonalYears} />
      <Footer logo={logo} user={user} />
    </Container>
  );
};
