/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import type { Image } from "skia-canvas";
import { InjectModel } from "@m8a/nestjs-typegoose";
import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { PlayerNotFoundException } from "@statsify/api-client";
import { PlayerService } from "#player";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getMinecraftTexturePath } from "@statsify/assets";
import { isUuid, normalizeUuid } from "@statsify/util";
import { keepAliveAgent } from "#hypixel";
import { renderSkin } from "@statsify/skin-renderer";
import type { ReturnModelType } from "@typegoose/typegoose";

const MOJANG_REQUEST_TIMEOUT = 5_000;

async function requestTexture(url: string) {
  const response = await fetch(url.replace(/^http:/, "https:"), {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
  });

  if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

  return Buffer.from(await response.arrayBuffer());
}

/**
 * Whether a player without a skin gets Alex rather than Steve, by the rule before 1.19.3 added seven more defaults:
 * `UUID.hashCode() & 1`, the XOR of the last hex digit of each of the UUID's four 32-bit words.
 */
const isAlex = (uuid: string) =>
  ((Number.parseInt(uuid[7], 16) ^
    Number.parseInt(uuid[15], 16) ^
    Number.parseInt(uuid[23], 16) ^
    Number.parseInt(uuid[31], 16)) &
    1) ===
  1;

async function resolveSkin(
  uuid: string,
  skinUrl?: string,
  slim = false
): Promise<{ skin: Image; slim: boolean }> {
  if (skinUrl) return { skin: await loadImage(await requestTexture(skinUrl)), slim };

  const alex = isAlex(normalizeUuid(uuid));
  return {
    skin: await loadImage(
      getMinecraftTexturePath(`textures/entity/${alex ? "alex" : "steve"}.png`)
    ),
    slim: alex,
  };
}

function drawHead(skin: Image, size: number): Promise<Buffer> {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);

  ctx.drawImage(skin, 8, 8, 8, 8, 0, 0, size, size);
  ctx.drawImage(skin, 40, 8, 8, 8, 0, 0, size, size);

  return canvas.toBuffer("png");
}

@Injectable()
export class SkinService {
  private readonly playerService: PlayerService;
  private readonly skinModel: ReturnModelType<typeof Skin>;

  constructor(
    playerService: PlayerService,
    @InjectModel(Skin) skinModel: ReturnModelType<typeof Skin>
  ) {
    this.playerService = playerService;
    this.skinModel = skinModel;
  }

  async getHead(uuid: string, size: number): Promise<Buffer> {
    const { skin } = await this.getSkin(uuid)
      .then((skin) => resolveSkin(uuid, skin?.skinUrl, skin?.slim))
      .catch(() => resolveSkin(uuid));

    return drawHead(skin, size);
  }

  /**
   * The face of the skin stored for a player however old it is, or Steve's or Alex's: never asks
   * Minecraft's session server, so the site's traffic doesn't spend its rate limit.
   */
  async getStoredHead(uuid: string, size: number): Promise<Buffer> {
    const stored = await this.getStoredSkin(uuid);
    const { skin } = await resolveSkin(uuid, stored?.skinUrl, stored?.slim);
    return drawHead(skin, size);
  }

  async getRender(uuid: string, extruded: boolean): Promise<Buffer> {
    return this.renderSkinTexture(uuid, await this.getSkin(uuid), extruded);
  }

  async getStoredRender(uuid: string): Promise<Buffer> {
    return this.renderSkinTexture(uuid, await this.getStoredSkin(uuid), false);
  }

  async getStoredTexture(uuid: string): Promise<{ texture: Buffer; slim: boolean }> {
    return this.getSkinTexture(uuid, await this.getStoredSkin(uuid));
  }

  async getSkin(tag: string): Promise<Skin> {
    const isUsername = !isUuid(tag);
    const key = isUsername ? tag.toLowerCase() : normalizeUuid(tag);

    const cachedSkin = await this.skinModel
      .findOne()
      .where(isUsername ? "usernameToLower" : "uuid")
      .equals(key)
      .lean()
      .exec();

    if (cachedSkin && Date.now() < cachedSkin.expiresAt) {
      return cachedSkin;
    }

    const uuid = isUsername ? await this.playerService.getUuid(key) : key;

    const skin = await this.requestSkin(uuid).catch((error) => {
      if (cachedSkin) return cachedSkin;
      throw error;
    });

    // Cache for 3 hours
    skin.expiresAt = Date.now() + 1000 * 60 * 60 * 3;

    await this.skinModel.replaceOne({ uuid }, skin, { upsert: true }).lean().exec();

    return skin;
  }

  private async getSkinTexture(
    uuid: string,
    skin: Skin | null
  ): Promise<{ texture: Buffer; slim: boolean }> {
    const { skin: image, slim } = await resolveSkin(uuid, skin?.skinUrl, skin?.slim);
    // This field is set by loadImage from `@statsify/rendering`
    const { _data: texture } = image as unknown as { _data: Buffer };
    return { texture, slim };
  }

  private async renderSkinTexture(
    uuid: string,
    skin: Skin | null,
    extruded: boolean
  ): Promise<Buffer> {
    const { texture, slim } = await this.getSkinTexture(uuid, skin);
    return renderSkin(texture, slim, extruded);
  }

  private getStoredSkin(uuid: string): Promise<Skin | null> {
    return this.skinModel.findOne().where("uuid").equals(normalizeUuid(uuid)).lean().exec();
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

if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest;

  describe("isAlex", () => {
    it("matches the parity of Java's UUID.hashCode()", () => {
      expect(isAlex("069a79f444e94726a5befca90e38aaf5")).toBe(false);
      expect(isAlex("853c80ef3c3749fdaa49938b674adae6")).toBe(true);
      expect(isAlex("00000001000000010000000000000000")).toBe(false);
    });
  });
}
