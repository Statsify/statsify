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
import { COMPONENT_LIFETIME, type Interaction, parseCustomId } from "#interaction";
import type { AbstractCommandListener, CommandContext, InteractionHook } from "#command";

type PaginateInteractionContent = IMessage | Message | EmbedBuilder | Canvas;

type PaginateInteractionContentGenerator = (
  t: LocalizeFunction
) => PaginateInteractionContent | Promise<PaginateInteractionContent>;

export type Page = PageInput &
  ({ subPages: SubPage[] } | { generator: PaginateInteractionContentGenerator });
export type SubPage = PageInput & {
  generator: PaginateInteractionContentGenerator;
};

interface PageInput {
  label: LocalizationString;
  emoji?: LocalizationString | false;
}

type PageId = `${number}|${number}`;

/**
 *
 * @param context The context of the command
 * @param pages The array of pages to paginate against
 * @param getCustomId Returns a custom id ending with `page`, whose route re-runs the command.
 * Without it, the buttons stop after 5 minutes
 */
export async function paginate(
  context: CommandContext,
  pages: Page[],
  getCustomId?: (page: string) => string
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

  // If there is only one page with no sub pages, return the message immediately without pagination
  if (pages.length === 1 && "generator" in pages[0]) return getMessage(0, 0);

  if (getCustomId) {
    let [index, subIndex] = getRequestedPage(context.getInteraction());
    if (index >= pages.length) [index, subIndex] = [0, 0];

    const page = pages[index];
    if ("subPages" in page && subIndex >= page.subPages.length) subIndex = 0;

    const message = await getMessage(index, subIndex);

    message.components = [
      new PageController(pages, index, getCustomId).getActionRow(),
      "subPages" in page && page.subPages.length > 1
        ? new PageController(page.subPages, subIndex, getCustomId, index).getActionRow()
        : undefined,
    ].filter((row) => row !== undefined);

    return message;
  }

  const userId = context.getInteraction().getUserId();
  const listener = context.getListener();

  let currentIndex = 0;
  let currentSubIndex = 0;

  const mainController = new PageController(pages, currentIndex);

  const page = pages[currentIndex];
  let subController =
    "subPages" in page && page.subPages.length > 1
      ? new PageController(page.subPages, currentSubIndex)
      : undefined;

  mainController.register(listener, (interaction, index) => handler(interaction, index, 0));
  subController?.register(listener, (interaction, subIndex) =>
    handler(interaction, currentIndex, subIndex)
  );

  async function handler(interaction: Interaction, index: number, subIndex: number) {
    interaction.setLocale(t.locale);

    // Send an ephemeral preview if the user is not the one who initiated the interaction
    if (interaction.getUserId() !== userId) {
      const message = await getMessage(index, subIndex);
      return interaction.sendFollowup({
        ...message,
        components: [],
        ephemeral: true,
      });
    }

    if (index !== currentIndex) {
      subController?.unregister(listener);
      mainController.switchPage(index);

      currentIndex = index;
      currentSubIndex = 0;

      if ("subPages" in pages[index] && pages[index].subPages.length > 1) {
        subController = new PageController(pages[index].subPages, currentSubIndex);
        subController.register(listener, (interaction, subIndex) =>
          handler(interaction, currentIndex, subIndex)
        );
      } else {
        subController = undefined;
      }
    } else if (subIndex !== currentSubIndex) {
      subController?.switchPage(subIndex);
      currentSubIndex = subIndex;
    }

    const message = await getMessage(index, subIndex);

    message.components = [mainController.getActionRow(), subController?.getActionRow()].filter(
      (row) => row !== undefined
    );

    return context.reply(message);
  }

  function onTimeout() {
    mainController.unregister(listener);
    subController?.unregister(listener);
    cache.clear();
    return context.reply({ components: [] });
  }

  setTimeout(onTimeout, COMPONENT_LIFETIME);

  const message = await getMessage(currentIndex, currentSubIndex);
  message.components = [mainController.getActionRow(), subController?.getActionRow()].filter(
    (row) => row !== undefined
  );

  return message;
}

/**
 *
 * @param context The context of the command
 * @param pages The array of pages to paginate against
 * @param getCustomId Returns a custom id ending with `page`, whose route re-runs the command.
 * Without it, the buttons stop after 5 minutes
 * @param forwardButton The button to use for forward pagination
 * @param backwardButton The button to use for back pagination
 * @param invertButtons Whether to invert the buttons (backward becomes forward, forward becomes backward)
 */
export async function scrollingPagination(
  context: CommandContext,
  pages: PaginateInteractionContentGenerator[],
  getCustomId?: (page: string) => string,
  forwardButton?: ButtonBuilder,
  backwardButton?: ButtonBuilder,
  invertButtons = false
) {
  let currentIndex = 0;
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

  const controller = [
    backwardButton ?? new ButtonBuilder().emoji(t("emojis:backward")),
    forwardButton ?? new ButtonBuilder().emoji(t("emojis:forward")),
  ];

  if (invertButtons) controller.reverse();

  if (getCustomId) {
    const interaction = context.getInteraction();

    const index = interaction.isMessageComponentInteraction()
      ? getScrolledPage(parseCustomId(interaction.getCustomId()).values.at(-1)!, pages.length)
      : 0;

    const [prevTarget, nextTarget] = getScrollTargets(index);
    controller[0].customId(getCustomId(prevTarget));
    controller[1].customId(getCustomId(nextTarget));

    const message = await getMessage(index);
    message.components = [new ActionRowBuilder(controller)];

    return message;
  }

  const userId = context.getInteraction().getUserId();
  const listener = context.getListener();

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

      const message = await getMessage(page);

      if (interaction.getUserId() === userId) {
        currentIndex = page;
        message.components = [new ActionRowBuilder(controller)];
        return context.reply(message);
      }

      return interaction.sendFollowup({
        ...message,
        components: [],
        ephemeral: true,
      });
    });
  }

  function onTimeout() {
    for (const component of controller) {
      listener.removeHook(component.getCustomId());
    }
    context.reply({ components: [] });
    cache.clear();
  }

  setTimeout(onTimeout, COMPONENT_LIFETIME);

  const message = await getMessage(currentIndex);
  message.components = [new ActionRowBuilder(controller)];

  return message;
}

// Ids hold the current page, since with two pages both buttons would target the same one
export function getScrollTargets(page: number) {
  return [`prev.${page}`, `next.${page}`] as const;
}

export function getScrolledPage(target: string, pageCount: number) {
  const [direction, page] = target.split(".");
  return (Number(page) + (direction === "prev" ? pageCount - 1 : 1)) % pageCount;
}

function getRequestedPage(interaction: Interaction): [index: number, subIndex: number] {
  if (!interaction.isMessageComponentInteraction()) return [0, 0];

  const target = interaction.isSelectMenuInteraction()
    ? interaction.getData().values[0]
    : parseCustomId(interaction.getCustomId()).values.at(-1)!;

  const [index, subIndex = 0] = target.split(".").map(Number);
  return [index, subIndex];
}

async function contentToMessage(content: PaginateInteractionContent): Promise<Message> {
  if (content instanceof Message) return content;
  if (content instanceof EmbedBuilder) return new Message({ embeds: [content] });
  if (content instanceof Canvas)
    return new Message({
      files: [
        {
          name: "image.png",
          data: await content.toBuffer("png"),
          type: "image/png",
        },
      ],
      attachments: [],
    });

  return new Message(content);
}

class PageController {
  #menu: SelectMenuBuilder | ButtonBuilder[];

  constructor(
    pages: PageInput[],
    selected: number,
    getCustomId?: (page: string) => string,
    parentIndex?: number
  ) {
    const target = (index: number) =>
      parentIndex === undefined ? `${index}` : `${parentIndex}.${index}`;

    if (pages.length > 5) {
      const menu = new SelectMenuBuilder();
      if (getCustomId) menu.customId(getCustomId(parentIndex === undefined ? "menu" : "submenu"));

      for (const [index, page] of pages.entries()) {
        const option = new SelectMenuOptionBuilder().label(page.label).value(target(index));
        if (page.emoji) option.emoji(page.emoji);
        menu.option(option);
      }

      menu.activeOption(selected);
      this.#menu = menu;
    } else {
      this.#menu = pages.map((page, index) => {
        const button = new ButtonBuilder().label(page.label).style(ButtonStyle.Secondary);
        if (getCustomId) button.customId(getCustomId(target(index)));
        if (page.emoji) button.emoji(page.emoji);
        if (index === selected) button.style(ButtonStyle.Primary);
        return button;
      });
    }
  }

  switchPage(index: number) {
    if (this.#menu instanceof SelectMenuBuilder) {
      this.#menu.activeOption(index);
      return;
    }

    for (const [i, button] of this.#menu.entries()) {
      button.style(i === index ? ButtonStyle.Primary : ButtonStyle.Secondary);
    }
  }

  getActionRow(): ActionRowBuilder {
    if (this.#menu instanceof SelectMenuBuilder) return new ActionRowBuilder([this.#menu]);
    return new ActionRowBuilder(this.#menu);
  }

  register(
    listener: AbstractCommandListener,
    handler: (interaction: Interaction, index: number) => ReturnType<InteractionHook>
  ) {
    if (this.#menu instanceof SelectMenuBuilder) {
      return listener.addHook(this.#menu.getCustomId(), (interaction) => {
        const index = Number(interaction.getData().values[0]);
        return handler(interaction, index);
      });
    }

    for (const [index, button] of this.#menu.entries()) {
      listener.addHook(button.getCustomId(), (interaction) => handler(interaction, index));
    }
  }

  unregister(listener: AbstractCommandListener) {
    if (this.#menu instanceof SelectMenuBuilder) {
      listener.removeHook(this.#menu.getCustomId());
    } else {
      for (const button of this.#menu) {
        listener.removeHook(button.getCustomId());
      }
    }
  }
}

if (import.meta.vitest) {
  const { suite, it, expect } = import.meta.vitest;

  suite("getScrolledPage", () => {
    it("should wrap forward from the last page to the first", () => {
      expect(getScrolledPage("next.4", 5)).toBe(0);
    });

    it("should wrap backward from the first page to the last", () => {
      expect(getScrolledPage("prev.0", 5)).toBe(4);
    });

    it("should move one page from the middle", () => {
      expect(getScrolledPage("next.2", 5)).toBe(3);
      expect(getScrolledPage("prev.2", 5)).toBe(1);
    });
  });
}
