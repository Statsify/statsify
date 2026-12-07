/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

// A scaled-down 64 px logo would blur, so favicon.ico has 16 and 32 px icons.
export const LOGO_ICON = {
  rel: "icon",
  href: "/favicon.ico",
  sizes: "16x16 32x32 48x48 64x64 128x128 256x256",
};

// Browsers smooth a scaled favicon, so the face is drawn at 32 px.
export const playerTabIcon = (loaderData: unknown) => {
  const uuid = (loaderData as { uuid?: string } | undefined)?.uuid;
  return uuid ? `/api/skin/head?uuid=${uuid}&size=32` : undefined;
};
