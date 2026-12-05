/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { SuccessResponse } from "./success.response.js";
import type {
  BingoView,
  ItemMatch,
  MayorView,
  PlayerRef,
  PriceView,
  SkyBlockProfileView,
  SkyBlockProfilesView,
} from "@statsify/skyblock";

export class GetSkyBlockProfilesResponse extends SuccessResponse {
  player: SkyBlockProfilesView;
}

export class GetSkyBlockProfileResponse extends SuccessResponse {
  profile: SkyBlockProfileView;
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
