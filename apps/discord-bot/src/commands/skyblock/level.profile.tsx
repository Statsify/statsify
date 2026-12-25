/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { If, type SidebarItem, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { formatMarketNote } from "./skyblock-format.js";
import { LevelBar } from "./components/LevelBar.js";
import type { SkyBlockProfileProps } from "./skyblock.command.js";

export const SkyBlockLevelProfile = ({ profile, t, icons, ...card }: SkyBlockProfileProps) => {
  const section = profile.member.level!;
  const { level, market, bagReadable, sources } = section;
  const bagHidden = !bagReadable && !profile.newProfile;

  const sidebar: SidebarItem[] = [[t("skyblock.xp"), t(level.xp), "§3"]];

  const stacked = market || sources.some(({ outsideBag }) => outsideBag);

  const getSourceValue = ({ xp, outsideBag, cost, coinsPerXp }: (typeof sources)[number]) => {
    if (outsideBag) return `§3${t("skyblock.xpOnceInBag", { xp: t(xp) })}`;

    const gain = `§3${t("skyblock.xpGain", { xp: t(xp) })}`;

    if (cost === undefined || coinsPerXp === undefined) return gain;

    const perXp = t("skyblock.perXp", { coins: t(Math.floor(coinsPerXp)) });

    return `${gain} §8• §6${t(Math.floor(cost))} §7(${perXp})`;
  };

  const items = sources.map((source) => ({
    texture: source.texture,
    name: `§f${source.name}`,
    value: getSourceValue(source),
  }));

  return (
    <Card {...card} name={profile.displayName} sidebar={sidebar}>
      <Table.table>
        <Table.tr>
          <LevelBar title={t("skyblock.level")} level={level} color={profile.levelColor} t={t} />
        </Table.tr>
      </Table.table>
      {items.length > 0 ? (
        <>
          <box width="100%">
            <text>{`§l${t(market ? "skyblock.cheapestXp" : "skyblock.mostXp")}`}</text>
          </box>
          <ItemGrid items={items} icons={icons} stacked={stacked} padLastRow />
        </>
      ) : (
        <If condition={!bagHidden}>
          <Empty text={t("skyblock.noXpSources")} />
        </If>
      )}
      <If condition={bagHidden}>
        <Empty text={t("skyblock.accessoriesHidden")} color="§c" />
      </If>
      <Empty text={formatMarketNote(t, section, profile.gameMode)} />
    </Card>
  );
};
