/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { HistoricalTimeData } from "./components/Historical/Header.js";
import type { Canvas, Image } from "skia-canvas";
import type { Player, User } from "@statsify/schemas";
import type { TOptions } from "i18next";

interface ILocalizeFunction {
  (key: string | string[]): string;
  (
    key: string | string[],
    options?: (TOptions & { returnDetails?: true; returnObjects?: true }) | string
  ): string;
  (key: string | string[], defaultValue?: string, options?: TOptions | string): string;
  (key: number): string;
}

export type LocalizeFunction = ILocalizeFunction & { locale: string };

export type ProfileTime = "LIVE" | HistoricalTimeData;

export interface BaseProfileProps {
  skin: Image;
  player: Player;
  background: Canvas | Image;
  logo: Image;
  user: User | null;
  badge?: Image;
  t: LocalizeFunction;
  time: ProfileTime;
}
