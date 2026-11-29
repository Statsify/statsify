/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Box } from "~/components/ui/box";
import {
  type MotionValue,
  easeIn,
  easeOut,
  motion,
  useTransform,
} from "motion/react";
import { MotionValueTableData } from "~/components/ui/table-motion";
import { Nametag } from "~/components/ui/nametag";
import { Skin } from "~/components/ui/skin";
import { useTranslation } from "react-i18next";
import { cn } from "~/lib/util";
import { formatDate, subDays } from "date-fns";

interface WoolWarsPreviewProps {
  className?: string;
  uuid: string;
  prefixName: string;
  daysBack: MotionValue<number>;
}

export function WoolWarsPreview({
  className,
  uuid,
  prefixName,
  daysBack,
}: WoolWarsPreviewProps) {
  const today = new Date();
  const { t } = useTranslation();

  const oldDate = useTransform(daysBack, (daysBack) =>
    formatDate(subDays(today, daysBack), "MM/dd/yyyy"),
  );

  const intFormatter = Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  });

  const decimalFormatter = Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });

  const daysBackFormatted = useTransform(
    daysBack,
    intFormatter.format.bind(intFormatter),
  );

  const wins = useTransform(daysBack, [0, 3, 7], [0, 44, 132], {
    ease: easeIn,
  });
  const losses = useTransform(daysBack, [0, 3, 7], [0, 21, 42], {
    ease: easeOut,
  });
  const wlr = useTransform(() => wins.get() / (losses.get() || 1));

  const winsFormatted = useTransform(
    wins,
    intFormatter.format.bind(intFormatter),
  );
  const lossesFormatted = useTransform(
    losses,
    intFormatter.format.bind(intFormatter),
  );
  const wlrFormatted = useTransform(
    wlr,
    decimalFormatter.format.bind(decimalFormatter),
  );

  return (
    <div
      className={cn("grid grid-cols-3 gap-2 sm:whitespace-nowrap", className)}
    >
      <div className="col-span-3 grid grid-cols-[minmax(min-content,max-content)_1fr] lg:grid-cols-content-3 gap-2 text-center">
        <Skin
          uuid={uuid}
          className="hidden lg:block lg:col-span-1 lg:row-span-3"
        />
        <Nametag
          prefixName={prefixName}
          className="col-span-2 col-start-1 lg:col-start-2"
        />
        <Box className="col-span-2 content:text-mc-1.5 content:lg:text-mc-2">
          {/* "Today" differs between the cached HTML and the visitor's clock;
              the animation rewrites it anyway. */}
          Started <motion.span suppressHydrationWarning>{oldDate}</motion.span>{" "}
          (<motion.span>{daysBackFormatted}</motion.span> days ago)
        </Box>
        <Box className="font-bold content:flex content:items-center content:justify-center content:text-mc-1.5 content:lg:text-mc-2">
          Session
        </Box>
        <Box className="content:text-mc-1.5 content:lg:text-mc-2">
          <span className="font-bold">
            <span className="text-mc-red">Wool</span>
            <span className="text-mc-blue">Games</span> {t("home.stats")}
          </span>{" "}
          <wbr />
          <span className="hidden md:inline">(WoolWars)</span>
        </Box>
      </div>
      <MotionValueTableData
        title={t("default:stats.wins")}
        value={winsFormatted}
        color="text-mc-green"
      />
      <MotionValueTableData
        title={t("default:stats.losses")}
        value={lossesFormatted}
        color="text-mc-red"
      />
      <MotionValueTableData
        title="WLR"
        value={wlrFormatted}
        color="text-mc-gold"
      />
    </div>
  );
}
