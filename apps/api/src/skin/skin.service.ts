/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import type { Image } from "skia-canvas";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { PlayerNotFoundException } from "@statsify/api-client";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, loadImage, renderHead } from "@statsify/rendering";
import { fetch } from "undici";
import { getDefaultSkin } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { renderSkin } from "@statsify/skin-renderer";
import type { ReturnModelType } from "@typegoose/typegoose";

const MOJANG_REQUEST_TIMEOUT = 5_000;

@Injectable()
export class SkinService {
  private readonly skinModel: ReturnModelType<typeof Skin>;

  constructor(@InjectModel(Skin) skinModel: ReturnModelType<typeof Skin>) {
    this.skinModel = skinModel;
  }

  async getHead(uuid: string, size: number): Promise<Buffer> {
    const { skin } = await this.getSkinImage(uuid);
    return renderHead(skin, size);
  }

  async getRender(uuid: string, extruded: boolean): Promise<Buffer> {
    const { skin, slim } = await this.getSkinImage(uuid);
    // This field is set by loadImage from `@statsify/rendering`
    const { _data: buffer } = skin as unknown as { _data: Buffer };
    return renderSkin(buffer, slim, extruded);
  }

  async getSkin(tag: string): Promise<Skin> {
    tag = tag.replaceAll("-", "").toLowerCase();
    const isUsername = tag.length <= 16;

    const cachedSkin = await this.skinModel
      .findOne()
      .where(isUsername ? "usernameToLower" : "uuid")
      .equals(tag)
      .lean()
      .exec();

    if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
      return cachedSkin;
    }

    const uuid = isUsername ? await this.getUuid(tag) : tag;

    const skin = await this.requestSkin(uuid).catch((error) => {
      if (cachedSkin) return cachedSkin;
      throw error;
    });

    // Cache for 3 hours
    skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;

    await this.skinModel.replaceOne({ uuid }, skin, { upsert: true }).lean().exec();

    return skin;
  }

  private async getSkinImage(uuid: string): Promise<{ skin: Image; slim: boolean }> {
    const skin = await this.getSkin(uuid).catch((error) => {
      if (error instanceof PlayerNotFoundException) return;
      if (error instanceof InternalServerErrorException) return;
      throw error;
    });

    if (skin?.skinUrl) {
      const image = await this.requestTexture(skin.skinUrl)
        .then((texture) => loadImage(texture))
        .catch(() => undefined);
      if (image) return { skin: image, slim: skin.slim ?? false };
    }

    const { texture, slim } = getDefaultSkin(uuid);
    return { skin: await loadImage(texture), slim };
  }

  private async requestTexture(url: string) {
    const response = await fetch(url.replace(/^http:/, "https:"), {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    });

    if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

    return Buffer.from(await response.arrayBuffer());
  }

  private async getUuid(username: string): Promise<string> {
    const response = await fetch(`https://api.mojang.com/users/profiles/minecraft/${username}`, {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
    });

    if (response.status === 404) throw new PlayerNotFoundException();
    if (!response.ok) throw new InternalServerErrorException();

    const body = (await response.json()) as MojangProfile;
    return body.id;
  }

  private async requestSkin(uuid: string) {
    const response = await fetch(
      `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`,
      {
        dispatcher: keepAliveAgent,
        signal: AbortSignal.timeout(MOJANG_REQUEST_TIMEOUT),
      }
    );

    if (response.status === 204) throw new PlayerNotFoundException();
    if (response.status !== 200) throw new InternalServerErrorException();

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
