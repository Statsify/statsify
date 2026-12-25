/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Canvas, type Image } from "skia-canvas";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { keepAliveAgent } from "../hypixel.ts";
import { renderSkin } from "@statsify/skin-renderer";
import type { AppContext } from "../orpc.ts";
import { err, ok, Result, safeTry } from "neverthrow";
import {
  MojangUnavailableError,
  PlayerNotFoundError,
  PlayerSearchBy,
  type PlayerInput,
} from "@statsify/contract";
import { fetchJson, TransportError } from "../fetch.ts";

const MOJANG_REQUEST_TIMEOUT = 5_000;

export const MojangErrorKind = {
  Ratelimited: "Ratelimited",
  Undocumented: "Undocumented",
};

export type MojagnErrorKind = (typeof MojangErrorKind)[keyof typeof MojangErrorKind];

class MojangError extends Error {
  kind: MojagnErrorKind;
  status: number;

  constructor(kind: MojagnErrorKind, status: number, message: string, options?: ErrorOptions) {
    super(message, options);
    this.kind = kind;
    this.message = message;
  }

  static ratelimited(status: number) {
    return new MojangError(MojangErrorKind.Ratelimited, status, "Request Ratelimited");
  }
}

async function fetchUuid(
  username: string
): Promise<Result<string, PlayerNotFoundError | MojangError | TransportError>> {
  const body = await fetchJson(`https://api.mojang.com/users/profiles/minecraft/${username}`, {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    mapHttpError: async (response) => {
      if (response.status === 404) return new PlayerNotFoundError();
      if (response.status === 429) return MojangError.ratelimited(response.status);

      const bodyText = await response.text().catch(() => "");
      return new MojangError(MojangErrorKind.Undocumented, response.status, bodyText);
    },
  });

  return body.map((profile) => profile.id);
}

async function fetchSkin(
  id: string
): Promise<Result<Skin, PlayerNotFoundError | MojangError | TransportError>> {
  const body = await fetchJson(`https://sessionserver.mojang.com/session/minecraft/profile/${id}`, {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    mapHttpError: async (response) => {
      // TODO: handle this being a 204 which yields repsonse.ok === true
      if (response.status === 204) return new PlayerNotFoundError();
      if (response.status === 429) return MojangError.ratelimited(response.status);

      const bodyText = await response.text().catch(() => "");
      return new MojangError(MojangErrorKind.Undocumented, response.status, bodyText);
    },
  });

  return body.map((data) => new Skin(data));
}

function skinFilters(input: PlayerInput) {
  switch (input.kind) {
    case PlayerSearchBy.Id:
      return { uuid: input.id };
    case PlayerSearchBy.Name:
      return { usernameToLower: input.name.toLowerCase() };
  }
}

function getUuidFromInput(
  input: PlayerInput
): Promise<Result<string, PlayerNotFoundError | MojangError | TransportError>> {
  switch (input.kind) {
    case PlayerSearchBy.Id:
      return Promise.resolve(ok(input.id));
    case PlayerSearchBy.Name:
      return fetchUuid(input.name);
  }
}

export async function getSkin(
  ctx: AppContext,
  input: PlayerInput
): Promise<Result<Skin, PlayerNotFoundError | MojangUnavailableError>> {
  const cachedSkin: Skin | null = await ctx.skins.findOne(skinFilters(input)).lean().exec();

  if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
    return ok(cachedSkin);
  }

  const skinResult = await safeTry(async function* () {
    const uuid = yield* await getUuidFromInput(input);
    const skin = yield* await fetchSkin(uuid);

    // Cache for 3 hours
    skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;
    await ctx.skins.replaceOne({ uuid }, skin, { upsert: true }).exec();

    return ok(skin);
  });

  return skinResult.orElse((error) => {
    if (error instanceof PlayerNotFoundError) return err(error);
    if (cachedSkin) return ok(cachedSkin);
    return err(new MojangUnavailableError({ cause: error }));
  });
}

const HTTP_REGEX = /^http:/;

// TODO: add proper error handling
async function fetchSkinTextures(url: string) {
  const response = await fetch(url.replace(HTTP_REGEX, "https:"), {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
  });

  if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  const image = await loadImage(buffer);

  return ok(image);
}

async function drawHead(textures: Image): Promise<Buffer> {
  const size = 8;

  await using canvas = new Canvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  ctx.drawImage(textures, 8, 8, 8, 8, 0, 0, size, size);
  ctx.drawImage(textures, 40, 8, 8, 8, 0, 0, size, size);

  return canvas.toBuffer("png");
}

export async function getHead(
  ctx: AppContext,
  id: string
): Promise<Result<Buffer, PlayerNotFoundError | MojangUnavailableError>> {
  return safeTry(async function* () {
    const skin = yield* await getSkin(ctx, { kind: PlayerSearchBy.Id, id });
    await using textures = yield* await fetchSkinTextures(skin.skinUrl);

    const buffer = await drawHead(textures);
    return ok(buffer);
  });
}

// TODO: this changed the logic for how fallbacks work. Instead of always returning a default skin this will now return an error, so the bot will need some sort of default skin always loaded.
export async function getRender(
  ctx: AppContext,
  id: string,
  extruded: boolean
): Promise<Result<Buffer, PlayerNotFoundError | MojangUnavailableError>> {
  return safeTry(async function* () {
    const skin = yield* await getSkin(ctx, { kind: PlayerSearchBy.Id, id });
    await using textures = yield* await fetchSkinTextures(skin.skinUrl);

    // This field is set by loadImage from `@statsify/rendering`
    const { _data: image } = textures as unknown as { _data: Buffer };

    const buffer = await renderSkin(image, skin.slim ?? false, extruded);
    return ok(buffer);
  });
}
