/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  ApiService,
  Command,
  CommandContext,
  EmbedBuilder,
  ErrorMessage,
  type IMessage,
  type LocalizationString,
  SubCommand,
} from "@statsify/discord";
import { ButtonStyle } from "discord-api-types/v10";
import { STATUS_COLORS } from "@statsify/logger";
import { confirmAction } from "#lib/confirm-action";

interface SessionChange {
  warning: LocalizationString;
  button: LocalizationString;
  success: LocalizationString;
  change: (uuid: string) => Promise<unknown>;
}

export function confirmSessionChange(
  context: CommandContext,
  { warning, button, success, change }: SessionChange
): IMessage {
  const uuid = context.getUser()?.uuid;

  if (!uuid) throw new ErrorMessage("verification.requiredVerification");

  return confirmAction(context, {
    prompt: { embeds: [new EmbedBuilder().color(STATUS_COLORS.warn).description(warning)] },
    confirmLabel: button,
    confirmStyle: ButtonStyle.Danger,
    onConfirm: async () => {
      await change(uuid);

      return { embeds: [new EmbedBuilder().color(STATUS_COLORS.success).description(success)] };
    },
  });
}

@Command({ description: "Reset" })
export class ResetCommand {
  readonly #apiService: ApiService;

  constructor(apiService: ApiService) {
    this.#apiService = apiService;
  }

  @SubCommand({ description: (t) => t("commands.reset-session"), ephemeral: true })
  session(context: CommandContext): IMessage {
    return confirmSessionChange(context, {
      warning: (t) => t("historical.resetSessionWarning"),
      button: (t) => t("historical.resetSessionButton"),
      success: (t) => t("historical.setSessionReset"),
      change: (uuid) => this.#apiService.resetPlayerSession(uuid),
    });
  }
}
