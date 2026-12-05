/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { fetchSkin } from "~/app/api/skin/fetch-skin";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const uuid = searchParams.get("uuid");
  const size = searchParams.get("size") ?? 160;
  return fetchSkin(request, `/skin/head?uuid=${uuid}&size=${size}`);
}
