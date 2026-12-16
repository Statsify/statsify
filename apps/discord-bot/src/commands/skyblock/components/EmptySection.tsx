/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Empty } from "./Empty.js";
import type { LocalizeFunction } from "@statsify/discord";

type CardSetting = "collections" | "inventory" | "skills";

function getApiSettingName(t: LocalizeFunction, setting: CardSetting) {
  const names: Record<CardSetting, string> = {
    collections: t("skyblock.apiSettings.collections"),
    inventory: t("skyblock.apiSettings.inventory"),
    skills: t("skyblock.apiSettings.skills"),
  };

  return names[setting];
}

export interface EmptySectionProps {
  setting: CardSetting;
  newProfile: boolean;
  empty: string;
  t: LocalizeFunction;
}

export const EmptySection = ({ setting, newProfile, empty, t }: EmptySectionProps) =>
  newProfile ? (
    <Empty text={empty} />
  ) : (
    <Empty text={t("skyblock.apiOffCard", { setting: getApiSettingName(t, setting) })} color="§c" />
  );
