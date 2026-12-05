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
import { InjectRedis } from "#redis";
import { Injectable, InternalServerErrorException, NotFoundException } from "@nestjs/common";
import { PlayerNotFoundException } from "@statsify/api-client";
import { Redis } from "ioredis";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getMinecraftTexturePath } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { type Armor, type ArmorPiece, renderSkin } from "@statsify/skin-renderer";
import type { ArmorDto, ArmorPieceDto, SKULLS, SkinRenderDto } from "#dtos";
import type { ReturnModelType } from "@typegoose/typegoose";
import { readFile } from "node:fs/promises";

const MOJANG_REQUEST_TIMEOUT = 5_000;

@Injectable()
export class SkinService {
  private readonly skinModel: ReturnModelType<typeof Skin>;
  private readonly redis: Redis;

  constructor(
    @InjectModel(Skin) skinModel: ReturnModelType<typeof Skin>,
    @InjectRedis() redis: Redis
  ) {
    this.skinModel = skinModel;
    this.redis = redis;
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

  async getRender(
    uuid: string,
    extruded: boolean,
    { yaw, pose, cape, armor = {} }: Omit<SkinRenderDto, "uuid">
  ): Promise<Buffer> {
    const [skin, resolvedArmor] = await Promise.all([this.getSkin(uuid), this.resolveArmor(armor)]);

    const [{ skin: image }, capeImage] = await Promise.all([
      this.resolveSkin(skin.skinUrl, skin.slim),
      cape && skin.capeUrl ? loadTexture(skin.capeUrl) : undefined,
    ]);

    return renderSkin(imageData(image), skin.slim ?? false, extruded, {
      yaw,
      pose,
      armor: resolvedArmor,
      glint: GLINT,
      cape: capeImage && imageData(capeImage),
    });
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

  private async resolveArmor(armor: ArmorDto): Promise<Armor> {
    const [helmet, chestplate, leggings, boots] = await Promise.all([
      this.resolveHelmet(armor.helmet),
      armor.chestplate && resolveArmorPiece(armor.chestplate, 1),
      armor.leggings && resolveArmorPiece(armor.leggings, 2),
      armor.boots && resolveArmorPiece(armor.boots, 1),
    ]);

    return { helmet, chestplate, leggings, boots };
  }

  private async resolveHelmet(helmet: ArmorDto["helmet"]): Promise<ArmorPiece | undefined> {
    if (!helmet) return;
    if (helmet.head !== undefined) return this.resolveHead(helmet.head);

    // 1.8 draws no glint on a worn skull or player head
    if (helmet.skull !== undefined) {
      return { texture: SKULL_TEXTURES[helmet.skull], enchanted: false, skull: true };
    }

    return resolveArmorPiece(helmet, 1);
  }

  private async resolveHead(hash: string): Promise<ArmorPiece> {
    const key = `head:${hash}`;
    let head = await this.redis.getBuffer(key);

    if (!head) {
      head = imageData(await loadTexture(`https://textures.minecraft.net/texture/${hash}`));

      // The hash pins the image, so this expiry only bounds how many heads Redis keeps
      await this.redis.set(key, head, "EX", 60 * 60 * 24 * 30);
    }

    return { texture: head, enchanted: false, skull: true };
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

// This field is set by loadImage from `@statsify/rendering`
const imageData = (image: Image) => {
  const { _data: data } = image as unknown as { _data: Buffer };
  return data;
};

const loadTexture = async (url: string) => {
  const response = await fetch(url, {
    dispatcher: keepAliveAgent,
    signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
  });

  if (response.status === 404) throw new NotFoundException("texture");
  if (!response.ok) throw new Error(`Fetching ${url} failed with status code ${response.status}`);

  return loadImage(Buffer.from(await response.arrayBuffer()));
};

const readTexture = (name: string) => readFile(getMinecraftTexturePath(`textures/${name}.png`));

const [GLINT, skeleton, witherSkeleton, zombie, creeper] = await Promise.all([
  readTexture("misc/enchanted_item_glint"),
  readTexture("entity/skeleton/skeleton"),
  readTexture("entity/skeleton/wither_skeleton"),
  readTexture("entity/zombie/zombie"),
  readTexture("entity/creeper/creeper"),
]);

const SKULL_TEXTURES: Record<(typeof SKULLS)[number], Buffer> = {
  skeleton,
  wither_skeleton: witherSkeleton,
  zombie,
  creeper,
};

const UNDYED_LEATHER = 0xa0_65_40;

// 1.8 has no copper or netherite armor, and 26.3 draws it in 1.8's layout
const MODERN_ARMOR = new Set<ArmorPieceDto["material"]>(["copper", "netherite"]);

const getArmorTexturePath = (material: ArmorPieceDto["material"], layer: 1 | 2) => {
  if (!MODERN_ARMOR.has(material)) {
    return getMinecraftTexturePath(`textures/models/armor/${material}_layer_${layer}`);
  }

  const model = layer === 1 ? "humanoid" : "humanoid_leggings";
  return getMinecraftTexturePath(`textures/entity/equipment/${model}/${material}`, "26.3");
};

async function resolveArmorPiece(
  { material, color = UNDYED_LEATHER, enchanted = false }: ArmorPieceDto,
  layer: 1 | 2
): Promise<ArmorPiece> {
  const path = getArmorTexturePath(material, layer);
  if (material !== "leather") return { texture: await readFile(`${path}.png`), enchanted };

  // The dye tints the base, then the overlay adds the undyed details
  const [base, overlay] = await Promise.all([
    loadImage(`${path}.png`),
    loadImage(`${path}_overlay.png`),
  ]);
  const canvas = createCanvas(base.width, base.height);
  const ctx = canvas.getContext("2d");

  ctx.drawImage(base, 0, 0);

  const pixels = ctx.getImageData(0, 0, base.width, base.height);
  const dye = [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];

  for (let i = 0; i < pixels.data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      pixels.data[i + channel] = Math.floor((pixels.data[i + channel] * dye[channel]) / 255);
    }
  }

  ctx.putImageData(pixels, 0, 0);
  ctx.drawImage(overlay, 0, 0);

  return { texture: await canvas.toBuffer("png"), enchanted };
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
