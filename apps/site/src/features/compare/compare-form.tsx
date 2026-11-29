/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import {
  type GameFrame,
  gameLink,
  pageSearch,
} from "~/features/game/game-data";
import { useEffect, useId, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useRevealOnOpen } from "~/features/player/share-panel";
import { useTranslation } from "react-i18next";

export function ComparePanel({ id, page }: { id: string; page: GameFrame }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = pageSearch(page);

  return (
    <Box id={id} title={<h2 className="text-mc-1.5">{t("compare.title")}</h2>}>
      <CompareForm
        panelId={id}
        label={t("compare.player")}
        onCompare={(b) =>
          navigate({
            ...gameLink(
              { kind: "compare", a: page.username, b },
              page.game.key,
            ),
            search,
          })
        }
      />
    </Box>
  );
}

export function CompareForm({
  panelId,
  label,
  onCompare,
}: {
  panelId: string;
  label: string;
  onCompare: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  useRevealOnOpen(panelId);
  // Focusing the input must leave the panel heading in view.
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void onCompare(
          String(new FormData(event.currentTarget).get("b")).trim(),
        );
      }}
      className="flex flex-wrap items-center gap-3"
    >
      <label htmlFor={inputId} className="shrink-0 text-mc-1 text-mc-gray">
        {label}
      </label>
      <input
        ref={input}
        id={inputId}
        name="b"
        required
        autoComplete="off"
        spellCheck={false}
        className="h-11 min-w-0 grow basis-40 bg-blackify-800 px-3 text-mc-1.5 text-white focus-visible:focus-ring-inset"
      />
      <button
        type="submit"
        className="h-11 shrink-0 bg-blackify-800 px-3 text-mc-1.5 text-white hover:bg-blackify-700 focus-visible:focus-ring-inset"
      >
        {t("compare.submit")}
      </button>
    </form>
  );
}
