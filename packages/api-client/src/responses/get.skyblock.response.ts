/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { SuccessResponse } from "./success.response.ts";
import type {
  AuctionListing,
  BingoView,
  ItemMatch,
  MayorView,
  MemberView,
  PlayerRef,
  PriceView,
  SkyBlockProfileView,
} from "@statsify/skyblock";

export class GetSkyBlockProfileResponse<Member = Partial<MemberView>> extends SuccessResponse {
  profile: SkyBlockProfileView<Member>;
}

export class GetSkyBlockPriceResponse extends SuccessResponse {
  price: PriceView;
}

export class GetSkyBlockItemsResponse extends SuccessResponse {
  items: ItemMatch[];
}

export class GetSkyBlockMayorResponse extends SuccessResponse {
  mayor: MayorView;
}

export class GetSkyBlockBingoResponse extends SuccessResponse {
  bingo: PlayerRef & BingoView;
}

export class GetSkyBlockAuctionsResponse extends SuccessResponse {
  auctions: PlayerRef & { listings: AuctionListing[] };
}
