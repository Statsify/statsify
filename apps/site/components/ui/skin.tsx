/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import Image from "next/image";
import { Box } from "./box";
import { ComponentProps } from "react";

export function Skin({
  uuid,
  className = "",
  ...props
}: ComponentProps<typeof Box> & { uuid: string }) {
  return (
    <Box
      {...props}
      className={`content:relative content:flex content:justify-center content:min-w-[180px] content:h-full ${className}`}
    >
      <Image
        src={`/api/skin/render?uuid=${uuid}`}
        fill
        alt="skin"
        className="object-top object-cover pointer-events-none"
      />
    </Box>
  );
}

export function SkinHead({
  uuid,
  size = 32,
  className,
}: {
  uuid: string;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      height={size}
      width={size}
      alt="skin"
      src={`/api/skin/head?uuid=${uuid}&size=${size}`}
      style={{ imageRendering: "pixelated" }}
      unoptimized
      className={className}
    />
  );
}
