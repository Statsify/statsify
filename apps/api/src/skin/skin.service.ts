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
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getMinecraftTexturePath } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { renderSkin } from "@statsify/skin-renderer";
import type { ReturnModelType } from "@typegoose/typegoose";

const MOJANG_REQUEST_TIMEOUT = 5_000;
const REFRESH_AFTER = 1000 * 60 * 60 * 24;
const RETRY_AFTER = 1000 * 60 * 60;

@Injectable()
export class SkinService {
  private readonly skinModel: ReturnModelType<typeof Skin>;

  constructor(@InjectModel(Skin) skinModel: ReturnModelType<typeof Skin>) {
    this.skinModel = skinModel;
  }

  async getHead(uuid: string, size: number): Promise<Buffer> {
    const { skin } = await this.getSkin(uuid)
      .then((skin) => this.resolveSkin(skin?.skinUrl, skin?.slim ?? false))
      .catch(() => this.resolveSkin(undefined, false));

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
    const { skin: image } = await this.resolveSkin(skin.skinUrl, skin.slim);
    // This field is set by loadImage from `@statsify/rendering`
    const { _data: buffer } = image as unknown as { _data: Buffer };
    return renderSkin(buffer, skin.slim ?? false, extruded);
  }

  async getSkin(tag: string): Promise<Skin> {
    tag = tag.replaceAll("-", "").toLowerCase();
    const isUsername = tag.length <= 16;

    const cachedSkin = await this.skinModel
      .findOne()
      .where(isUsername ? "usernameToLower" : "uuid")
      .equals(tag)
      // Two skins can share a name after a rename
      .sort({ expiresAt: -1 })
      .lean()
      .exec();

    if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
      return cachedSkin;
    }

    const uuid = isUsername ? await this.getUuid(tag) : tag;

    if (cachedSkin?.uuid === uuid) {
      this.refresh(cachedSkin);
      return cachedSkin;
    }

    const skin = await this.requestSkin(uuid);

    return this.save(skin);
  }

  private async refresh({ uuid, expiresAt }: Skin) {
    const { modifiedCount } = await this.skinModel
      .updateOne({ uuid, expiresAt }, { expiresAt: Date.now() + RETRY_AFTER })
      .exec();

    if (modifiedCount !== 1) return;

    await this.requestSkin(uuid).then(
      (skin) => this.save(skin),
      async (error) => {
        if (error instanceof PlayerNotFoundException) {
          await this.skinModel.deleteOne({ uuid }).exec();
        }
      }
    );
  }

  private async save(skin: Skin): Promise<Skin> {
    skin.expiresAt = Date.now() + REFRESH_AFTER;
    await this.skinModel.replaceOne({ uuid: skin.uuid }, skin, { upsert: true }).lean().exec();
    return skin;
  }

  private async resolveSkin(
    skinUrl?: string,
    slim?: boolean
  ): Promise<{ skin: Image; slim: boolean }> {
    if (!skinUrl) {
      return {
        skin: await loadImage(getMinecraftTexturePath("textures/entity/steve.png")),
        slim: false,
      };
    }

    const skin = await loadImage(await this.requestTexture(skinUrl));

    return {
      skin,
      slim: slim ?? false,
    };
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
