/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import "../typegoose.ts";
import type { APIData } from "@statsify/util";
import type { Image } from "skia-canvas";
import { ORPCError } from "@orpc/server";
import { PlayerNotFoundException } from "@statsify/api-client";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getMinecraftTexturePath } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { getModelForClass } from "@typegoose/typegoose";
import { renderSkin } from "@statsify/skin-renderer";

const MOJANG_REQUEST_TIMEOUT = 5_000;

const skinModel = getModelForClass(Skin);

export async function getHead(uuid: string, size: number): Promise<Buffer> {
  const { skin } = await getSkin(uuid)
    .then((skin) => resolveSkin(skin?.skinUrl, skin?.slim ?? false))
    .catch(() => resolveSkin(undefined, false));

  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);

  ctx.drawImage(skin, 8, 8, 8, 8, 0, 0, size, size);
  ctx.drawImage(skin, 40, 8, 8, 8, 0, 0, size, size);

  return canvas.toBuffer("png");
}

export async function getRender(
  uuid: string,
  { extruded = false }: { extruded?: boolean } = {}
): Promise<Buffer> {
  const skin = await getSkin(uuid);
  const { skin: image } = await resolveSkin(skin.skinUrl, skin.slim);
  // This field is set by loadImage from `@statsify/rendering`
  const { _data: buffer } = image as unknown as { _data: Buffer };
  return renderSkin(buffer, skin.slim ?? false, extruded);
}

export async function getSkin(tag: string): Promise<Skin> {
  tag = tag.replaceAll("-", "").toLowerCase();
  const isUsername = tag.length <= 16;

  const cachedSkin = await skinModel
    .findOne()
    .where(isUsername ? "usernameToLower" : "uuid")
    .equals(tag)
    .lean()
    .exec();

  if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
    return cachedSkin;
  }

  const uuid = isUsername ? await getUuid(tag) : tag;

  const skin = await requestSkin(uuid).catch((error) => {
    if (cachedSkin) return cachedSkin;
    throw error;
  });

  // Cache for 3 hours
  skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;

  await skinModel.replaceOne({ uuid }, skin, { upsert: true }).lean().exec();

  return skin;
}

async function resolveSkin(
  skinUrl?: string,
  slim?: boolean
): Promise<{ skin: Image; slim: boolean }> {
  if (!skinUrl) {
    return {
      skin: await loadImage(getMinecraftTexturePath("textures/entity/steve.png")),
      slim: false,
    };
  }

  const skin = await loadImage(await requestTexture(skinUrl));

  return {
    skin,
    slim: slim ?? false,
  };
}

async function requestTexture(url: string) {
  const response = await fetch(url.replace(/^http:/, "https:"), {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
  });

  if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

  return Buffer.from(await response.arrayBuffer());
}

async function getUuid(username: string): Promise<string> {
  const response = await fetch(`https://api.mojang.com/users/profiles/minecraft/${username}`, {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
  });

  if (response.status === 404) throw new PlayerNotFoundException();
  if (!response.ok) throw new ORPCError("INTERNAL_SERVER_ERROR");

  const body = (await response.json()) as MojangProfile;
  return body.id;
}

async function requestSkin(uuid: string) {
  const response = await fetch(
    `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`,
    {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    }
  );

  if (response.status === 204) throw new PlayerNotFoundException();
  if (response.status !== 200) throw new ORPCError("INTERNAL_SERVER_ERROR");

  const body = (await response.json()) as APIData;

  return new Skin(body);
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
