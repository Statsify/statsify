/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Button } from "~/components/ui/button";
import { Error } from "~/components/ui/error";
import { Search } from "~/components/search";
import { UnknownPlayer } from "~/features/player/player-not-found";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

const route = getRouteApi("/{-$locale}/player/$name_/bingo");

export function PlayerNotFound() {
  const { name } = route.useParams();
  return <BingoPlayerNotFound name={name} />;
}

// Bingo reads stored players only, so an unknown name goes to its player page.
export function BingoPlayerNotFound({ name }: { name: string }) {
  const { t } = useTranslation();

  return (
    // The header has no search on Bingo pages.
    <Error className="flex-col-reverse md:flex-col">
      <Search
        key={name}
        className="w-full max-w-200 self-center"
        defaultValue={name}
        target="bingo"
        shortcut
      />
      <div className="flex w-full max-w-160 flex-col items-center gap-4 self-center">
        <UnknownPlayer name={name} />
        <h1 className="text-mc-3 lg:text-mc-4 text-mc-red font-bold">
          {t("bingo.notFound.title")}
        </h1>
        <p className="text-mc-1 sm:text-mc-1.5 text-mc-gray text-center">
          {t("bingo.notFound.description", { name })}
        </p>
        {name && (
          <Button
            asChild
            variant="primary"
            className="w-full self-center sm:w-auto sm:min-w-64"
          >
            <Link
              to="/{-$locale}/player/$name"
              params={{ name }}
              activeOptions={{ exact: true }}
            >
              {t("bingo.notFound.lookup", { name })}
            </Link>
          </Button>
        )}
      </div>
    </Error>
  );
}
