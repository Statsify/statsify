/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Button } from "~/components/ui/button";
import { Error } from "~/components/ui/error";
import { Link } from "@tanstack/react-router";
import { LogoError } from "~/components/icons/logo-error";
import { useTranslation } from "react-i18next";

// The defaults show when this renders above the locale layout's translations.
export function NotFound() {
  const { t } = useTranslation();

  return (
    <Error>
      <LogoError className="size-40 sm:size-64" />
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-mc-3 sm:text-mc-4 font-bold text-mc-red">
          {t("notFound.title", "OOPS!")}
        </h1>
        <p className="text-mc-1 sm:text-mc-1.5 text-mc-gray text-center">
          {t(
            "notFound.description",
            "Looks like the page you're trying to reach does not exist",
          )}
        </p>
        <Button asChild variant="primary" className="mt-2 min-w-48">
          <Link to="/{-$locale}">{t("error.home", "Home")}</Link>
        </Button>
      </div>
    </Error>
  );
}
