/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Image } from "skia-canvas";
import { readFile } from "node:fs/promises";

export const IMAGE_DOWNLOAD_TIMEOUT = 5_000;

const bufferToImage = (buffer: Buffer): Image => {
  const image = new Image(buffer);
  Object.defineProperty(image, "_data", { value: buffer });

  return image;
};

export const downloadImage = async (url: string): Promise<Buffer> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT) });

  if (!response.ok) {
    throw new Error(`Fetching ${url} failed with status code ${response.status}`, {
      cause: response.status,
    });
  }

  return Buffer.from(await response.arrayBuffer());
};

export const loadImage = async (url: string | Buffer): Promise<Image> => {
  if (Buffer.isBuffer(url)) return bufferToImage(url);
  if (url.startsWith("http")) return bufferToImage(await downloadImage(url));

  const buffer = await readFile(url);
  return bufferToImage(buffer);
};
