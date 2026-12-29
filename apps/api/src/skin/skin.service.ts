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
import { type Armor, type ArmorPiece, renderSkin } from "@statsify/skin-renderer";
import type { ArmorInput, ArmorPieceInput, Skull, SkinRenderOptions } from "@statsify/contract";
import { readFile } from "node:fs/promises";

const MOJANG_REQUEST_TIMEOUT = 5_000;

const PRONE_POSE_YAW = -0.9;

const UNDYED_LEATHER = 0xa0_65_40;

const SKULL_TEXTURES: Record<Skull, string> = {
  skeleton: "entity/skeleton/skeleton",
  wither_skeleton: "entity/skeleton/wither_skeleton",
  zombie: "entity/zombie/zombie",
  creeper: "entity/creeper/creeper",
};

const readTexture = (name: string) => readFile(getMinecraftTexturePath(`textures/${name}.png`));

export class SkinService {
  readonly #skinModel = getModelForClass(Skin);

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

  async getRender(
    uuid: string,
    extruded: boolean,
    { yaw, pose, cape, armor = {} }: SkinRenderOptions
  ): Promise<Buffer> {
    const [skin, resolvedArmor] = await Promise.all([
      this.getSkin(uuid),
      this.#resolveArmor(armor),
    ]);

    const enchanted = Object.values(resolvedArmor).some((piece) => piece?.enchanted);

    const [{ skin: image }, capeTexture, glint] = await Promise.all([
      this.#resolveSkin(skin.skinUrl, skin.slim),
      cape && skin.capeUrl ? this.#requestTexture(skin.capeUrl) : undefined,
      enchanted ? readTexture("misc/enchanted_item_glint") : undefined,
    ]);

    // This field is set by loadImage from `@statsify/rendering`
    const { _data: buffer } = image as unknown as { _data: Buffer };

    return renderSkin(buffer, skin.slim ?? false, extruded, {
      yaw: yaw ?? (pose === "swim" || pose === "fly" ? PRONE_POSE_YAW : undefined),
      pose,
      armor: resolvedArmor,
      glint,
      cape: capeTexture,
    });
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

  async #resolveArmor(armor: ArmorInput): Promise<Armor> {
    const [helmet, chestplate, leggings, boots] = await Promise.all([
      this.#resolveHelmet(armor.helmet),
      armor.chestplate && resolveArmorPiece(armor.chestplate, 1),
      armor.leggings && resolveArmorPiece(armor.leggings, 2),
      armor.boots && resolveArmorPiece(armor.boots, 1),
    ]);

    return { helmet, chestplate, leggings, boots };
  }

  async #resolveHelmet(helmet: ArmorInput["helmet"]): Promise<ArmorPiece | undefined> {
    if (!helmet) return;

    if ("head" in helmet) {
      return this.#resolveHead(helmet.head).catch((error) => {
        if (error instanceof ORPCError && error.code === "NOT_FOUND") return undefined;
        throw error;
      });
    }

    if ("skull" in helmet) {
      const texture = await readTexture(SKULL_TEXTURES[helmet.skull]);
      return { texture, enchanted: false, skull: true };
    }

    return resolveArmorPiece(helmet, 1);
  }

  async #resolveHead(hash: string): Promise<ArmorPiece> {
    const texture = await this.#requestTexture(`https://textures.minecraft.net/texture/${hash}`);
    return { texture, enchanted: false, skull: true };
  }

  async #requestTexture(url: string) {
    const response = await fetch(url.replace(/^http:/, "https:"), {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    });

    if (response.status === 404) throw new ORPCError("NOT_FOUND", { message: "texture" });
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

async function resolveArmorPiece(
  { material, color = UNDYED_LEATHER, enchanted = false }: ArmorPieceInput,
  layer: 1 | 2
): Promise<ArmorPiece> {
  const name = `models/armor/${material}_layer_${layer}`;

  if (material !== "leather") return { texture: await readTexture(name), enchanted };

  const [texture, overlay] = await Promise.all([readTexture(name), readTexture(`${name}_overlay`)]);

  return { texture, enchanted, color, overlay };
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
