/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Card } from "./components/Card.js";
import { Empty } from "./components/Empty.js";
import { ItemGrid } from "./components/ItemGrid.js";
import { add } from "@statsify/math";
import { formatTime } from "@statsify/util";
import type { AuctionListing, PlayerRef } from "@statsify/skyblock";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import type { ItemIcons } from "./components/ItemSlot.js";
import type { LocalizeFunction } from "@statsify/discord";
import type { SidebarItem } from "#components";

export const AUCTIONS_PER_PAGE = 12;

interface SkyBlockAuctionsProfileProps extends Omit<BaseProfileProps, "player" | "time"> {
  auctions: PlayerRef & { listings: AuctionListing[] };
  shown: AuctionListing[];
  icons: ItemIcons;
  now: number;
  title: string;
}

function formatStatus(t: LocalizeFunction, { sold, bin, bids, end }: AuctionListing, now: number) {
  if (sold) return `§a${t("skyblock.auctions.sold")}`;

  const kind = bin ? t("skyblock.auctions.bin") : t("skyblock.auctions.bids", { bids: t(bids) });

  return `§7${kind} • ${formatTime(end - now, { entries: 2 })}`;
}

const sumCoins = (listings: AuctionListing[]) => add(...listings.map(({ coins }) => coins));

export const SkyBlockAuctionsProfile = ({
  auctions: { displayName, listings },
  shown,
  icons,
  now,
  t,
  ...card
}: SkyBlockAuctionsProfileProps) => {
  const active = listings.filter(({ sold }) => !sold);
  const sold = listings.filter(({ sold }) => sold);

  const sidebar: SidebarItem[] = [
    [t("skyblock.auctions.active"), t(active.length), "§a"],
    [t("skyblock.auctions.askingTotal"), t(sumCoins(active)), "§6"],
    [t("skyblock.auctions.notCollected"), t(sold.length), "§e"],
    [t("skyblock.auctions.soldTotal"), t(sumCoins(sold)), "§6"],
  ];

  const items = shown.map((listing) => ({
    texture: listing.texture,
    name: listing.count > 1 ? `§f${listing.name} §7x${t(listing.count)}` : `§f${listing.name}`,
    value: `§6${t(listing.coins)} ${formatStatus(t, listing, now)}`,
  }));

  return (
    <Card {...card} name={displayName} sidebar={sidebar}>
      {items.length > 0 ? (
        <ItemGrid items={items} icons={icons} stacked padLastRow />
      ) : (
        <Empty text={t("skyblock.noAuctions")} />
      )}
    </Card>
  );
};
