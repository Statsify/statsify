/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { decodeAuctionItem } from "#prices";
import { toItemView } from "#items";
import type { ItemView } from "#types";
import type { APIData } from "@statsify/util";

export interface AuctionListing extends Pick<ItemView, "name" | "texture"> {
  id: string;
  count: number;
  bin: boolean;
  coins: number;
  bids: number;
  end: number;
  sold: boolean;
}

export function toAuctionListings(auctions: APIData[], now: number): AuctionListing[] {
  const listings: AuctionListing[] = [];

  for (const auction of auctions) {
    const { uuid, claimed, bin = false, starting_bid, highest_bid_amount, bids, end } = auction;
    const ended = end <= now;

    if (claimed || (ended && highest_bid_amount === 0)) continue;

    const item = decodeAuctionItem(auction);

    if (!item) continue;

    const { name, texture } = toItemView(item);

    listings.push({
      id: uuid,
      name,
      texture,
      count: item.Count,
      bin,
      coins: Math.max(starting_bid, highest_bid_amount),
      bids: bids.length,
      end,
      sold: ended,
    });
  }

  return listings.toSorted((a, b) => Number(a.sold) - Number(b.sold) || a.end - b.end);
}
