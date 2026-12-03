/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiService,
  ChoiceArgument,
  Command,
  CommandContext,
  EmbedBuilder,
  ErrorMessage,
  IMessage,
} from "@statsify/discord";
import { STATUS_COLORS } from "@statsify/logger";

@Command({
  description: (t) => t("commands.language"),
  args: [
    new ChoiceArgument({
      name: "language",
      required: true,
      choices: [
        ["Reset", "reset"],
        ["English, US (English, US)", "en-US"],
        ["中文 (Chinese, China)", "zh-CN"],
        ["繁體中文 (Chinese, Taiwan)", "zh-TW"],
        ["Čeština (Czech)", "cs"],
        ["Deutsch (German)", "de"],
        ["Magyar (Hungarian)", "hu"],
        ["Português do Brasil (Portuguese, Brazilian)", "pt-BR"],
        ["Türkçe (Turkish)", "tr"],
        ["Tiếng Việt (Vietnamese)", "vi"],
        ["Français (French)", "fr"],
        ["Ελληνικά (Greek)", "el"],
        ["Norsk (Norwegian)", "no"],
        ["Polski (Polish)", "pl"],
        ["Română (Romanian, Romania)", "ro"],
        ["Pусский (Russian)", "ru"],
        ["Español (Spanish)", "es-ES"],
        ["ไทย (Thai)", "th"],
        ["Svenska (Swedish)", "sv-SE"],
        ["Nederlands (Dutch)", "nl"],
        ["Suomi (Finnish)", "fi"],
        ["Italiano (Italian)", "it"],
        ["日本語 (Japanese)", "ja"],
        ["한국어 (Korean)", "ko"],
        ["Українська (Ukrainian)", "uk"],
      ],
    }),
  ],
})
export class LanguageCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  async run(context: CommandContext): Promise<IMessage> {
    const user = context.getUser();
    if (!user?.uuid) throw new ErrorMessage("verification.requiredVerification");

    let locale = context.option<string | null>("language");
    if (locale === "reset") locale = null;

    await this.#apiService.updateUser(user.id, { locale });

    const interaction = context.getInteraction();
    interaction.setLocale(locale);

    const embed = new EmbedBuilder()
      .color(STATUS_COLORS.success)
      .description((t) =>
        t("config.language.description", { locale: interaction.getLocale() })
      );

    return { embeds: [embed] };
  }
}
