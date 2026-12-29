/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  AbstractCommandListener,
  ActionRowBuilder,
  ApiService,
  ButtonBuilder,
  Command,
  EmbedBuilder,
  ErrorMessage,
  IMessage,
  LocalizeFunction,
  MemberService,
  ModalBuilder,
  TextInputBuilder,
} from "@statsify/discord";
import { ButtonStyle, InteractionResponseType, TextInputStyle } from "discord-api-types/v10";
import { STATUS_COLORS, setRequestAttributes } from "@statsify/logger";
import { User } from "@statsify/schemas";
import { analytics } from "@statsify/analytics";
import { config } from "@statsify/config";

const SUPPORT_BOT_GUILD_ID = await config("supportBot.guild");
const SUPPORT_BOT_MEMBER_ROLE_ID = await config("supportBot.memberRole");
const VERIFY_VIDEO = "https://www.youtube.com/watch?v=e5tF89tHEsg";

const VERIFY_MODAL = new ModalBuilder()
  .title((t) => t("verification.instructions.modal.title"))
  .customId("verification-modal")
  .component(
    new ActionRowBuilder().component(
      new TextInputBuilder()
        .label((t) => t("verification.instructions.modal.input"))
        .placeholder(() => "XXXX")
        .minLength(4)
        .maxLength(4)
        .style(TextInputStyle.Short)
        .required(true)
    )
  );

const VERIFY_BUTTON = new ButtonBuilder()
  .label((t) => t("verification.instructions.button"))
  .customId("verification-button")
  .style(ButtonStyle.Primary)
  .emoji((t) => t("emojis:text-select"));

@Command({ description: (t) => t("commands.verify"), cooldown: 5 })
export class VerifyCommand {
  readonly #apiService: ApiService;
  readonly #memberService: MemberService;

  constructor(apiService: ApiService, memberService: MemberService) {
    this.#apiService = apiService;
    this.#memberService = memberService;
  }

  async run(): Promise<IMessage> {
    const row = new ActionRowBuilder([VERIFY_BUTTON]);

    return {
      content: (t) =>
        `# [${t("verification.instructions.title")}](${VERIFY_VIDEO}) ${t("emojis:socials.h1.youtube")}\n${this.#verificationSteps(t, false)}`,
      components: [row],
    };
  }

  registerComponentListeners(listener: AbstractCommandListener) {
    listener.addHook(VERIFY_BUTTON.getCustomId(), (interaction) => {
      setRequestAttributes({ "discord.command": "verify" });

      return {
        type: InteractionResponseType.Modal,
        data: VERIFY_MODAL.build(interaction.t()),
      };
    });

    listener.addHook(VERIFY_MODAL.getCustomId(), async (interaction) => {
      setRequestAttributes({ "discord.command": "verify" });

      const savedUser = await this.#apiService.getUser(interaction.getUserId());
      if (savedUser?.locale) interaction.setLocale(savedUser.locale);
      setRequestAttributes({ "statsify.user.tier": User.getTierName(savedUser) });

      const t = interaction.t();
      const data = interaction.getData();
      const code = data.components[0].components[0].value as string;

      if (!/^\d{4}$/.test(code)) {
        const error = this.#invalidCodeError();

        return interaction.sendFollowup({
          ...error,
          ephemeral: true,
        });
      }

      const userId = interaction.getUserId();
      const user = await this.#apiService.verifyUser(code, userId);

      if (!user) {
        const error = this.#invalidCodeError();

        return interaction.sendFollowup({
          ...error,
          ephemeral: true,
        });
      }

      analytics?.capture({
        event: "account verified",
        serverId: interaction.getGuildId(),
        properties: { locale: interaction.getLocale() },
      });

      await this.#memberService
        .addRole(SUPPORT_BOT_GUILD_ID, userId, SUPPORT_BOT_MEMBER_ROLE_ID)
        .then(() => this.#apiService.updateUser(userId, { serverMember: true }))
        .catch(() => null);

      const player = await this.#apiService.getPlayer(user.uuid as string);

      const displayName = this.#apiService.emojiDisplayName(t, player.displayName);

      const embed = new EmbedBuilder()
        .description((t) => t("verification.successfulVerification", { displayName }))
        .color(STATUS_COLORS.success);

      return interaction.sendFollowup({ embeds: [embed], ephemeral: true });
    });
  }

  #verificationSteps(t: LocalizeFunction, inEmbed: boolean): string {
    const minecraft = inEmbed ? t("emojis:socials.embed.minecraft") : t("emojis:socials.minecraft");
    const check = inEmbed ? t("emojis:socials.embed.check") : t("emojis:socials.check");
    const discord = inEmbed ? t("emojis:socials.embed.discord") : t("emojis:socials.discord");

    return [
      `${minecraft} ${t("verification.instructions.steps.one")}`,
      `${check} ${t("verification.instructions.steps.two")}`,
      `${discord} ${t("verification.instructions.steps.three")}`,
    ].join("\n");
  }

  #invalidCodeError() {
    const button = new ButtonBuilder()
      .label((t) => t("verification.invalidCode.button"))
      .style(ButtonStyle.Link)
      .url(VERIFY_VIDEO)
      .emoji((t) => t("emojis:socials.button.youtube"));

    return new ErrorMessage(
      (t) => t("verification.invalidCode.title"),
      (t) => `${t("verification.invalidCode.description")}\n\n${this.#verificationSteps(t, true)}`,
      { buttons: [button] }
    );
  }
}

@Command({ description: (t) => t("commands.verify"), cooldown: 5 })
export class LinkCommand extends VerifyCommand {}
