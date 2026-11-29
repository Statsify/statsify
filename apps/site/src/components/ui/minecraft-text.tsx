/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { minecraftColors } from "@statsify/util/minecraft-colors";

const COLORS = new Map(
  minecraftColors.map(({ code, hex }) => [code.slice(1), hex]),
);
const WHITE = COLORS.get("f")!;

export function MinecraftText({
  children,
  className,
}: {
  children: string | string[];
  className?: string;
}) {
  const input = typeof children === "string" ? children : children.join("");
  const [prefix, ...runs] = input.split("§");

  let bold = false;
  let italic = false;
  let color = WHITE;

  const parts = [{ text: prefix, bold, italic, color }];

  for (const run of runs) {
    const modifier = run[0];
    let text = run.slice(1);

    switch (modifier) {
      case "l":
        bold = true;
        break;

      case "o":
        italic = true;
        break;

      case "r":
        bold = false;
        italic = false;
        color = WHITE;
        break;

      default: {
        const hex = COLORS.get(modifier);
        if (hex) color = hex;
        else text = `§${run}`;
      }
    }

    parts.push({ text, bold, italic, color });
  }

  return (
    <span>
      {parts
        .filter((part) => part.text.length > 0)
        .map((part, index) => (
          <span
            key={index}
            className={`${part.bold ? "font-bold" : ""} ${part.italic ? "italic" : "not-italic"} ${className ?? ""}`}
            style={{ color: part.color }}
          >
            {part.text}
          </span>
        ))}
    </span>
  );
}
