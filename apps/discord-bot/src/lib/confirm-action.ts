/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  type CommandContext,
  type IMessage,
  type Interaction,
  type LocalizationString,
} from "@statsify/discord";
import { ButtonStyle } from "discord-api-types/v10";

const CONFIRM_TIMEOUT = 300_000;

interface ConfirmActionOptions {
  prompt: IMessage;
  confirmLabel: LocalizationString;
  confirmStyle?: ButtonStyle;
  onConfirm: () => Promise<IMessage>;
}

export function confirmAction(
  context: CommandContext,
  { prompt, confirmLabel, confirmStyle = ButtonStyle.Success, onConfirm }: ConfirmActionOptions
): IMessage {
  const t = context.t();
  const listener = context.getListener();

  const confirmButton = new ButtonBuilder()
    .label(confirmLabel)
    .emoji(t("emojis:check"))
    .style(confirmStyle);

  const cancelButton = new ButtonBuilder()
    .label((t) => t("confirm.cancel"))
    .emoji(t("emojis:cross"))
    .style(ButtonStyle.Secondary);

  const timeout = setTimeout(() => {
    removeHooks();
    void context.reply({
      content: (t) => t("confirm.expired"),
      embeds: [],
      attachments: [],
      components: [],
    });
  }, CONFIRM_TIMEOUT);

  function removeHooks() {
    listener.removeHook(confirmButton.getCustomId());
    listener.removeHook(cancelButton.getCustomId());
  }

  let answered = false;

  async function close(interaction: Interaction, run: () => Promise<IMessage>) {
    if (answered) return;
    answered = true;
    clearTimeout(timeout);
    interaction.setLocale(t.locale);

    try {
      await context.reply({ ...(await run()), components: [] });
    } catch (error) {
      await context.reply({ components: [] });
      throw error;
    } finally {
      removeHooks();
    }
  }

  listener.addHook(confirmButton.getCustomId(), (interaction) => close(interaction, onConfirm));

  listener.addHook(cancelButton.getCustomId(), (interaction) =>
    close(interaction, async () => ({
      content: (t) => t("confirm.canceled"),
      embeds: [],
      attachments: [],
    }))
  );

  return {
    ...prompt,
    components: [new ActionRowBuilder([confirmButton, cancelButton])],
  };
}
