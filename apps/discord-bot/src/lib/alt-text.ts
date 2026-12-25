/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Footer, Header, HeaderBody, List, Sidebar } from "#components";
import { type TextNode, type Theme, render } from "@statsify/rendering";
import type { IMessage, InteractionAttachment } from "@statsify/discord";

const ALT_TEXT_CHARACTER_LIMIT = 1024;
const PROGRESS_BAR = /\[[|■]+\]/;

const getText = (node: JSX.Element): string[] => {
  if (node.type === "text") {
    const text = (node.props.text as TextNode[])
      .map(({ text }) => text)
      .join("")
      .trim();
    return PROGRESS_BAR.test(text) ? [] : [text];
  }

  if (node.type === "img" && node.props.alt) return [node.props.alt];

  return node.children?.flatMap(getText) ?? [];
};

const joinWords = (texts: string[]) => texts.filter(Boolean).join(" ");

const getListRows = (list: JSX.Element) => {
  const columns = list.children!.map((column) =>
    column.children!.map((cell) => joinWords(getText(cell)))
  );

  return columns[0].map((_, index) => joinWords(columns.map((column) => column[index])));
};

const getAltText = (card: JSX.Element): string => {
  const header: string[] = [];
  const cells: string[] = [];

  const walk = (node: JSX.Element, inHeader = false) => {
    if (node.component === Sidebar.name || node.component === Footer.name) return;

    const isHeader = inHeader || node.component === Header.name;

    if (node.component === HeaderBody.name) {
      header.push(getText(node).at(-1)!);
    } else if (node.component === List.name) {
      cells.push(...getListRows(node));
    } else if (isHeader && node.type === "text") {
      header.push(...getText(node));
    } else if (
      !isHeader &&
      node.children?.some((child) => child.type === "text" || child.props.alt)
    ) {
      cells.push(joinWords(getText(node)));
    } else {
      for (const child of node.children ?? []) walk(child, isHeader);
    }
  };

  walk(card);

  let altText = header.filter(Boolean).join(", ");
  let separator = altText ? ": " : "";

  for (const cell of cells.filter(Boolean)) {
    const next = `${altText}${separator}${cell}`;

    if (next.length > ALT_TEXT_CHARACTER_LIMIT) break;

    altText = next;
    separator = ", ";
  }

  return altText;
};

export const renderAttachment = async (
  card: JSX.Element,
  name: string,
  theme?: Theme
): Promise<InteractionAttachment> => {
  const description = getAltText(card);
  const canvas = render(card, theme);

  return {
    name,
    data: await canvas.toBuffer("png"),
    type: "image/png",
    description,
  };
};

export const renderWithAltText = async (card: JSX.Element, theme?: Theme): Promise<IMessage> => ({
  files: [await renderAttachment(card, "image.png", theme)],
  attachments: [],
});
