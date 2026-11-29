/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import { Error, ErrorText } from "~/components/ui/error";
import {
  type HypixelLookupAction,
  HypixelLookup,
} from "~/components/hypixel-lookup";
import { Skin } from "~/components/ui/skin";
import { PLACEHOLDER_UUID, isPlayerTag } from "~/lib/uuid";
import { HOLD_SCRIPT } from "./recent";
import { RecentPlayers } from "./recent-players";
import { cn } from "~/lib/util";
import { useHydrated, useNavigate, useParams } from "@tanstack/react-router";
import { lookupPlayer } from "./player-actions";
import type { ReactNode } from "react";
import { rememberPlayer } from "./resolve";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { PlayerIdentity } from "@statsify/contract";

export function UnknownPlayer({ name }: { name: string }) {
  return (
    <div className="flex max-w-full flex-col items-center gap-4">
      <Skin uuid={PLACEHOLDER_UUID} className="h-40 sm:h-64" />
      <Box className="max-w-full content:truncate content:mc-crisp">
        <span className="text-mc-dark-red">[</span>
        <span className="text-mc-red">???</span>
        <span className="text-mc-dark-red">]</span> {name}
      </Box>
    </div>
  );
}

export function PlayerNotFound() {
  const { name = "" } = useParams({ strict: false });
  return <PlayerNotFoundView name={name} recent />;
}

/**
 * The player-not-found page with the Turnstile-gated "Look up on Hypixel"
 * action, or Bingo's own `search` and action
 * (`children`), since its header has no search. With `recent`, the recently
 * viewed players follow.
 */
export function PlayerNotFoundView({
  name,
  lookup,
  onFound,
  turnstileSiteKey,
  search,
  recent = false,
  children,
}: {
  name: string;
  lookup?: HypixelLookupAction<PlayerIdentity>;
  onFound?: (identity: PlayerIdentity) => Promise<void>;
  turnstileSiteKey?: string;
  search?: ReactNode;
  recent?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  // A name no account can have has nothing to look up.
  const valid = isPlayerTag(name);

  // `gap-8` is the gap `RecentPlayers` takes back while it holds nothing.
  return (
    <Error
      className={cn(
        search && "flex-col-reverse md:flex-col",
        recent && "gap-8",
      )}
    >
      {recent && <HoldScript />}
      {search}
      <div className="flex w-full max-w-160 flex-col items-center gap-4 self-center">
        <UnknownPlayer name={name} />
        <ErrorText
          heading={
            <h1 className="mc-crisp text-mc-3 lg:text-mc-4 text-mc-red font-bold">
              {t("player.notFound.title")}
            </h1>
          }
        >
          <p className="mc-crisp text-mc-1.5 sm:text-mc-2 text-mc-gray text-center">
            {t(
              valid ? "player.notFound.description" : "player.notFound.invalid",
              { name },
            )}
          </p>
        </ErrorText>
        {valid &&
          (children ?? (
            <LookupButton
              name={name}
              lookup={lookup}
              onFound={onFound}
              turnstileSiteKey={turnstileSiteKey}
            />
          ))}
      </div>
      {recent && <RecentPlayers />}
    </Error>
  );
}

// Rendered only while hydrating, as `ClockScript` is.
function HoldScript() {
  const hydrated = useHydrated();
  return (
    !hydrated && (
      <script
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: HOLD_SCRIPT }}
      />
    )
  );
}

export function LookupButton({
  name,
  lookup = lookupPlayer,
  onFound,
  turnstileSiteKey,
}: {
  name: string;
  lookup?: HypixelLookupAction<PlayerIdentity>;
  onFound?: (identity: PlayerIdentity) => Promise<void>;
  turnstileSiteKey?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return (
    <HypixelLookup
      name={name}
      lookup={lookup}
      onFound={(identity) => {
        // Replace the cached miss before opening the player page.
        rememberPlayer(queryClient, identity);
        if (onFound) return onFound(identity);
        return navigate({
          to: ".",
          params: (previous) => ({ ...previous, name: identity.username }),
          search: true,
        });
      }}
      unknown={t("player.notFound.unknown", { name })}
      turnstileSiteKey={turnstileSiteKey}
    />
  );
}
