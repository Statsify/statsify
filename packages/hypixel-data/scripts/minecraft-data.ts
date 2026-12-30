/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

export const DOWNLOAD_TIMEOUT = 60_000;

const MINECRAFT_DATA =
  "https://raw.githubusercontent.com/PrismarineJS/minecraft-data/3.117.0/data/pc";

export async function fetchMinecraftData<T>(path: string): Promise<T> {
  const response = await fetch(`${MINECRAFT_DATA}/${path}`, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
  });

  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json() as Promise<T>;
}
