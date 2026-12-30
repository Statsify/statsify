/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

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
import { type BufferRedisClient, type RedisClient, withBuffers } from "#redis";
import { secondsInDay } from "date-fns/constants";

const MOJANG_REQUEST_TIMEOUT = 5_000;

const HEAD_TTL_SECONDS = secondsInDay * 30;

export class SkinService {
  readonly #skinModel = getModelForClass(Skin);
  readonly #redis: BufferRedisClient;

  constructor(redis: RedisClient) {
    this.#redis = withBuffers(redis);
  }

  async getHead(uuid: string, size: number): Promise<Buffer> {
    const { skin } = await this.getSkin(uuid)
      .then((skin) => this.#resolveSkin(skin?.skinUrl, skin?.slim ?? false))
      .catch(() => this.#resolveSkin(undefined, false));

    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);

    ctx.drawImage(skin, 8, 8, 8, 8, 0, 0, size, size);
    ctx.drawImage(skin, 40, 8, 8, 8, 0, 0, size, size);

    return canvas.toBuffer("png");
  }

  async getRender(uuid: string, extruded: boolean): Promise<Buffer> {
    const skin = await this.getSkin(uuid);
    const { skin: image } = await this.#resolveSkin(skin.skinUrl, skin.slim);
    // This field is set by loadImage from `@statsify/rendering`
    const { _data: buffer } = image as unknown as { _data: Buffer };
    return renderSkin(buffer, skin.slim ?? false, extruded);
  }

  async getSkin(tag: string): Promise<Skin> {
    tag = tag.replaceAll("-", "").toLowerCase();
    const isUsername = tag.length <= 16;

    const cachedSkin = await this.#skinModel
      .findOne()
      .where(isUsername ? "usernameToLower" : "uuid")
      .equals(tag)
      .lean()
      .exec();

    if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
      return cachedSkin;
    }

    const uuid = isUsername ? await this.#getUuid(tag) : tag;

    const skin = await this.#requestSkin(uuid).catch((error) => {
      if (cachedSkin) return cachedSkin;
      throw error;
    });

    // Cache for 3 hours
    skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;

    await this.#skinModel.replaceOne({ uuid }, skin, { upsert: true }).lean().exec();

    return skin;
  }

  async #resolveSkin(skinUrl?: string, slim?: boolean): Promise<{ skin: Image; slim: boolean }> {
    if (!skinUrl) {
      return {
        skin: await loadImage(getMinecraftTexturePath("textures/entity/steve.png")),
        slim: false,
      };
    }

    const skin = await loadImage(await this.#requestTexture(skinUrl));

    return {
      skin,
      slim: slim ?? false,
    };
  }

  async getHeadTexture(hash: string): Promise<Buffer> {
    const key = `head:${hash}`;
    const cached = await this.#redis.get(key);

    if (cached) return cached;

    const head = await this.#requestTexture(`https://textures.minecraft.net/texture/${hash}`);
    await loadImage(head);
    await this.#redis.set(key, head, { expiration: { type: "EX", value: HEAD_TTL_SECONDS } });

    return head;
  }

  async #requestTexture(url: string) {
    const response = await fetch(url.replace(/^http:/, "https:"), {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    });

    if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

    return Buffer.from(await response.arrayBuffer());
  }

  async #getUuid(username: string): Promise<string> {
    const response = await fetch(`https://api.mojang.com/users/profiles/minecraft/${username}`, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    });

    if (response.status === 404) throw new PlayerNotFoundException();
    if (!response.ok) throw new ORPCError("INTERNAL_SERVER_ERROR");

    const body = (await response.json()) as MojangProfile;
    return body.id;
  }

  async #requestSkin(uuid: string) {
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
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
