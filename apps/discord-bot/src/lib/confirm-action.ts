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
  ErrorMessage,
  type IMessage,
  type LocalizationString,
  Message,
} from "@statsify/discord";
import { ButtonStyle } from "discord-api-types/v10";
import { Logger } from "@statsify/logger";

const logger = new Logger("ConfirmAction");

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

  const closeWith = (run: () => Promise<IMessage>) => () => {
    if (answered) return;
    answered = true;
    clearTimeout(timeout);

    return run()
      .catch((error): IMessage => {
        if (!(error instanceof Message)) logger.error(error);
        const errorMessage = error instanceof Message ? error : new ErrorMessage("errors.unknown");
        return { ...errorMessage, content: "", attachments: [] };
      })
      .then((message) => context.reply({ ...message, components: [] }))
      .finally(removeHooks);
  };

  listener.addHook(confirmButton.getCustomId(), closeWith(onConfirm));

  listener.addHook(
    cancelButton.getCustomId(),
    closeWith(async () => ({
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
