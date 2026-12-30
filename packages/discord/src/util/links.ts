/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ButtonBuilder, type LocalizationString } from "#messages";
import { ButtonStyle } from "discord-api-types/v10";

export const STATSIFY_LINKS = {
  invite: { label: (t) => t("embeds.links.invite"), url: "https://statsify.net/invite" },
  discord: { label: (t) => t("embeds.links.discord"), url: "https://discord.com/invite/5VgxMQY" },
  premium: { label: (t) => t("embeds.links.premium"), url: "https://statsify.net/premium" },
  website: { label: (t) => t("embeds.links.website"), url: "https://statsify.net/" },
  github: { label: (t) => t("embeds.links.github"), url: "https://github.com/Statsify/statsify" },
} satisfies Record<string, { label: LocalizationString; url: string }>;

export const linkButton = (
  link: keyof typeof STATSIFY_LINKS,
  url: string = STATSIFY_LINKS[link].url
) => new ButtonBuilder().label(STATSIFY_LINKS[link].label).style(ButtonStyle.Link).url(url);
