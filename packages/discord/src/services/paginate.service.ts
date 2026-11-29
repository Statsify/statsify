/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ButtonStyle } from "discord-api-types/v10";
import { Canvas } from "skia-canvas";

import {
  ActionRowBuilder,
  ButtonBuilder,
  EmbedBuilder,
  type IMessage,
  type LocalizationString,
  type LocalizeFunction,
  Message,
  SelectMenuBuilder,
  SelectMenuOptionBuilder,
} from "#messages";
import { Interaction } from "#interaction";
import type {
  AbstractCommandListener,
  CommandContext,
  InteractionHook,
} from "#command";

type PaginateInteractionContent = IMessage | Message | EmbedBuilder | Canvas;

type PaginateInteractionContentGenerator = (
  t: LocalizeFunction,
) => PaginateInteractionContent | Promise<PaginateInteractionContent>;

export type Page = PageInput &
  (
    | { subPages: SubPage[] }
    | { generator: PaginateInteractionContentGenerator }
  );
export type SubPage = PageInput & {
  generator: PaginateInteractionContentGenerator;
};

interface PageInput {
  label: LocalizationString;
  emoji?: LocalizationString | false;
}

type PageId = `${number}|${number}`;

interface PaginateOptions {
  timeout?: number;
  menu?: boolean;
}

/**
 *
 * @param context The context of the command
 * @param pages The array of pages to paginate against
 * @param options.timeout When to stop the pagination (ms), defaults to 300000
 * @param options.menu Pick pages from a select menu even when there are five or fewer
 */
export async function paginate(
  context: CommandContext,
  pages: Page[],
  { timeout = 300_000, menu = false }: PaginateOptions = {},
) {
  const cache = new Map<PageId, Message>();
  const t = context.t();

  const getMessage = async (index: number, subIndex: number) => {
    const pageId: PageId = `${index}|${subIndex}`;
    if (cache.has(pageId)) return cache.get(pageId)!;

    const page = pages[index];
    let content: PaginateInteractionContent;

    if ("subPages" in page) {
      const subPage = page.subPages[subIndex];
      content = await subPage.generator(t);
    } else {
      content = await page.generator(t);
    }

    const message = await contentToMessage(content);
    cache.set(pageId, message);

    return message;
  };

  const getMessageOrError = (index: number, subIndex: number) =>
    getMessage(index, subIndex).catch(errorToMessage);

  // If there is only one page with no sub pages, return the message immediately without pagination
  if (pages.length === 1 && "generator" in pages[0]) return getMessage(0, 0);

  const userId = context.getInteraction().getUserId();
  const listener = context.getListener();

  let currentIndex = 0;
  let currentSubIndex = 0;
  const editor = new ReplyEditor(context);

  const mainController =
    pages.length > 1
      ? new PageController(pages, currentIndex, menu)
      : undefined;

  const page = pages[currentIndex];
  let subController =
    "subPages" in page && page.subPages.length > 1
      ? new PageController(page.subPages, currentSubIndex)
      : undefined;

  const getActionRows = () =>
    [mainController?.getActionRow(), subController?.getActionRow()].filter(
      (row) => row !== undefined,
    );

  mainController?.register(listener, (interaction, index) =>
    handler(interaction, index, 0),
  );
  subController?.register(listener, (interaction, subIndex) =>
    handler(interaction, currentIndex, subIndex),
  );

  async function handler(
    interaction: Interaction,
    index: number,
    subIndex: number,
  ) {
    interaction.setLocale(t.locale);

    // Send an ephemeral preview if the user is not the one who initiated the interaction
    if (interaction.getUserId() !== userId) {
      const message = await getMessageOrError(index, subIndex);
      return interaction.sendFollowup({
        ...message,
        components: [],
        ephemeral: true,
      });
    }

    if (index !== currentIndex) {
      subController?.unregister(listener);
      mainController?.switchPage(index);

      currentIndex = index;
      currentSubIndex = 0;

      if ("subPages" in pages[index] && pages[index].subPages.length > 1) {
        subController = new PageController(
          pages[index].subPages,
          currentSubIndex,
        );
        subController.register(listener, (interaction, subIndex) =>
          handler(interaction, currentIndex, subIndex),
        );
      } else {
        subController = undefined;
      }
    } else if (subIndex !== currentSubIndex) {
      subController?.switchPage(subIndex);
      currentSubIndex = subIndex;
    }

    return editor.showPick(getMessageOrError(index, subIndex), getActionRows);
  }

  function onTimeout() {
    mainController?.unregister(listener);
    subController?.unregister(listener);
    cache.clear();
    return editor.timeOut();
  }

  setTimeout(onTimeout, timeout);

  const message = await getMessage(currentIndex, currentSubIndex);
  message.components = getActionRows();

  return message;
}

/**
 *
 * @param context The context of the command
 * @param pages The array of pages to paginate against
 * @param forwardButton The button to use for forward pagination
 * @param backwardButton The button to use for back pagination
 * @param invertButtons Whether to invert the buttons (backward becomes forward, forward becomes backward)
 * @param startingIndex  The starting page
 * @param timeout When to stop the pagination (ms), defaults to 300000
 */
export async function scrollingPagination(
  context: CommandContext,
  pages: PaginateInteractionContentGenerator[],
  forwardButton?: ButtonBuilder,
  backwardButton?: ButtonBuilder,
  invertButtons = false,
  startingIndex = 0,
  timeout = 300_000,
) {
  let currentIndex = startingIndex;
  const cache = new Map<number, Message>();
  const t = context.t();

  const getMessage = async (index: number) => {
    if (cache.has(index)) return cache.get(index)!;

    const content = await pages[index](t);
    const message = await contentToMessage(content);
    cache.set(index, message);

    return message;
  };

  if (pages.length === 1) return getMessage(currentIndex);

  const userId = context.getInteraction().getUserId();

  const controller = [
    backwardButton ?? new ButtonBuilder().emoji(t("emojis:backward")),
    forwardButton ?? new ButtonBuilder().emoji(t("emojis:forward")),
  ];

  if (invertButtons) controller.reverse();

  const listener = context.getListener();
  const editor = new ReplyEditor(context);

  for (const [index, component] of controller.entries()) {
    listener.addHook(component.getCustomId(), async (interaction) => {
      interaction.setLocale(t.locale);

      let page: number;

      if (index === 0) {
        // Backwards
        page = currentIndex === 0 ? pages.length - 1 : currentIndex - 1;
      } else {
        // Forwards
        page = currentIndex === pages.length - 1 ? 0 : currentIndex + 1;
      }

      const message = getMessage(page).catch(errorToMessage);

      if (interaction.getUserId() === userId) {
        currentIndex = page;
        return editor.showPick(message, () => [
          new ActionRowBuilder(controller),
        ]);
      }

      return interaction.sendFollowup({
        ...(await message),
        components: [],
        ephemeral: true,
      });
    });
  }

  function onTimeout() {
    for (const component of controller) {
      listener.removeHook(component.getCustomId());
    }
    editor.timeOut();
    cache.clear();
  }

  setTimeout(onTimeout, timeout);

  const message = await getMessage(currentIndex);
  message.components = [new ActionRowBuilder(controller)];

  return message;
}

async function contentToMessage(
  content: PaginateInteractionContent,
): Promise<Message> {
  if (content instanceof EmbedBuilder)
    return new Message({ embeds: [content] });

  const message =
    content instanceof Canvas
      ? new Message({
          files: [
            {
              name: "image.png",
              data: await content.toBuffer("png"),
              type: "image/png",
            },
          ],
          attachments: [],
        })
      : new Message(content);

  // An edit keeps every field it leaves out, such as an error's embed
  if (message.files) {
    message.content ??= "";
    message.embeds ??= [];
  }

  return message;
}

function errorToMessage(error: unknown) {
  if (!(error instanceof Message)) throw error;
  return new Message({
    ...error,
    content: error.content ?? "",
    attachments: [],
  });
}

class ReplyEditor {
  #picks = 0;
  #timedOut = false;
  #lastEdit: Promise<unknown> = Promise.resolve();

  public constructor(private readonly context: CommandContext) {}

  public async showPick(
    message: Promise<Message>,
    getActionRows: () => ActionRowBuilder[],
  ) {
    const pick = ++this.#picks;
    const picked = await message;

    return this.#queueEdit(() => {
      // A late edit for an earlier pick mustn't replace the newer pick's page
      if (pick !== this.#picks) return;

      // Buttons sent after the timeout would no longer respond
      picked.components = this.#timedOut ? [] : getActionRows();

      return this.context.reply(picked);
    });
  }

  public timeOut() {
    this.#timedOut = true;
    return this.#queueEdit(() => this.context.reply({ components: [] }));
  }

  // Discord keeps whichever edit lands last, even one that was sent first
  #queueEdit(edit: () => Promise<void> | undefined) {
    const sent = this.#lastEdit.then(edit);
    this.#lastEdit = sent.catch(() => null);
    return sent;
  }
}

class PageController {
  #menu: SelectMenuBuilder | ButtonBuilder[];

  public constructor(pages: PageInput[], selected: number, forceMenu = false) {
    if (forceMenu || pages.length > 5) {
      const menu = new SelectMenuBuilder();

      for (const [index, page] of pages.entries()) {
        const option = new SelectMenuOptionBuilder()
          .label(page.label)
          .value(`${index}`);
        if (page.emoji) option.emoji(page.emoji);
        menu.option(option);
      }

      menu.activeOption(selected);
      this.#menu = menu;
    } else {
      this.#menu = pages.map((page, index) => {
        const button = new ButtonBuilder()
          .label(page.label)
          .style(ButtonStyle.Secondary);
        if (page.emoji) button.emoji(page.emoji);
        if (index === selected) button.style(ButtonStyle.Primary);
        return button;
      });
    }
  }

  public switchPage(index: number) {
    if (this.#menu instanceof SelectMenuBuilder) {
      this.#menu.activeOption(index);
      return;
    }

    for (const [i, button] of this.#menu.entries()) {
      button.style(i === index ? ButtonStyle.Primary : ButtonStyle.Secondary);
    }
  }

  public getActionRow(): ActionRowBuilder {
    if (this.#menu instanceof SelectMenuBuilder)
      return new ActionRowBuilder([this.#menu]);
    return new ActionRowBuilder(this.#menu);
  }

  public register(
    listener: AbstractCommandListener,
    handler: (
      interaction: Interaction,
      index: number,
    ) => ReturnType<InteractionHook>,
  ) {
    if (this.#menu instanceof SelectMenuBuilder) {
      return listener.addHook(this.#menu.getCustomId(), (interaction) => {
        const index = Number(interaction.getData().values[0]);
        return handler(interaction, index);
      });
    }

    for (const [index, button] of this.#menu.entries()) {
      listener.addHook(button.getCustomId(), (interaction) =>
        handler(interaction, index),
      );
    }
  }

  public unregister(listener: AbstractCommandListener) {
    if (this.#menu instanceof SelectMenuBuilder) {
      listener.removeHook(this.#menu.getCustomId());
    } else {
      for (const button of this.#menu) {
        listener.removeHook(button.getCustomId());
      }
    }
  }
}
