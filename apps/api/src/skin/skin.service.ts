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
import { RESP_TYPES } from "redis";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getAssetPath, getMinecraftTexturePath } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { getHelmetModel, getKartModel, parseSuitPiece } from "./kart-cosmetics.ts";
import { getModelForClass } from "@typegoose/typegoose";
import { join } from "node:path";
import {
  type Armor,
  type ArmorPiece,
  type ModelInstance,
  ModelLibrary,
  renderScene,
  renderSkin,
} from "@statsify/skin-renderer";
import {
  type ArmorInput,
  type ArmorPieceInput,
  KART_CAMERA,
  type KartRenderInput,
  type Skull,
  type SkinRenderOptions,
} from "@statsify/contract";
import type { RedisClient } from "#redis";
import { access, readFile, readdir } from "node:fs/promises";

const MOJANG_REQUEST_TIMEOUT = 5_000;

const HEAD_TTL_SECONDS = 60 * 60 * 24 * 30;

const PRONE_POSE_YAW = -0.9;

export class SkinService {
  #kartLibrary?: Promise<ModelLibrary>;

  readonly #skinModel = getModelForClass(Skin);
  readonly #redis;

  constructor(redis: RedisClient) {
    this.#redis = redis.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer });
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

  async getRender(
    uuid: string,
    extruded: boolean,
    { yaw, pose, cape, armor = {} }: SkinRenderOptions
  ): Promise<Buffer> {
    const [skin, resolvedArmor] = await Promise.all([
      this.getSkin(uuid),
      this.#resolveArmor(armor),
    ]);

    const [{ skin: image }, capeTexture] = await Promise.all([
      this.#resolveSkin(skin.skinUrl, skin.slim),
      cape && skin.capeUrl ? this.#requestTexture(skin.capeUrl) : undefined,
    ]);

    return renderSkin(imageData(image), skin.slim ?? false, extruded, {
      yaw: yaw ?? (pose === "swim" || pose === "fly" ? PRONE_POSE_YAW : undefined),
      pose,
      armor: resolvedArmor,
      glint: GLINT,
      cape: capeTexture,
    });
  }

  async getKartRender({ uuid, ...options }: KartRenderInput): Promise<Buffer> {
    const kart = resolveKart(options, uuid !== undefined);

    const library = this.#getKartLibrary();
    const [loaded, player, armor] = await Promise.all([
      library,
      uuid
        ? this.getSkin(uuid).then((skin) => this.#resolveSkin(skin.skinUrl, skin.slim))
        : undefined,
      // The armor waits on the library so a missing pack answers 503, not ENOENT
      library.then(() => resolvePackArmor(KART_PACK, kart.suit)),
    ]);

    return renderKart(loaded, kart, {
      ...options,
      player: player && { skin: imageData(player.skin), slim: player.slim, armor },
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
    if ("head" in helmet) return this.#resolveHead(helmet.head);

    if ("skull" in helmet) {
      return { texture: SKULL_TEXTURES[helmet.skull], enchanted: false, skull: true };
    }

    return resolveArmorPiece(helmet, 1);
  }

  async #resolveHead(hash: string): Promise<ArmorPiece> {
    const key = `head:${hash}`;
    let head = await this.#redis.get(key);

    if (!head) {
      head = await this.#requestTexture(`https://textures.minecraft.net/texture/${hash}`);
      await this.#redis.set(key, head, { expiration: { type: "EX", value: HEAD_TTL_SECONDS } });
    }

    return { texture: head, enchanted: false, skull: true };
  }

  // Forgets a failed load, so a pack copied in after startup is picked up without a restart
  #getKartLibrary() {
    this.#kartLibrary ??= loadKartLibrary().catch((error) => {
      this.#kartLibrary = undefined;
      throw error;
    });

    return this.#kartLibrary;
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

// This field is set by loadImage from `@statsify/rendering`
const imageData = (image: Image) => {
  const { _data: data } = image as unknown as { _data: Buffer };
  return data;
};

const readTexture = (name: string) => readFile(getMinecraftTexturePath(`textures/${name}.png`));

const [GLINT, skeleton, witherSkeleton, zombie, creeper] = await Promise.all([
  readTexture("misc/enchanted_item_glint"),
  readTexture("entity/skeleton/skeleton"),
  readTexture("entity/skeleton/wither_skeleton"),
  readTexture("entity/zombie/zombie"),
  readTexture("entity/creeper/creeper"),
]);

const SKULL_TEXTURES: Record<Skull, Buffer> = {
  skeleton,
  wither_skeleton: witherSkeleton,
  zombie,
  creeper,
};

const UNDYED_LEATHER = 0xa0_65_40;
const MODERN_ARMOR: ArmorPieceInput["material"][] = ["copper", "netherite"];

const getArmorTexturePath = (
  material: ArmorPieceInput["material"],
  layer: 1 | 2,
  textures: string
) => {
  if (!MODERN_ARMOR.includes(material)) {
    return join(textures, `models/armor/${material}_layer_${layer}`);
  }

  const model = layer === 1 ? "humanoid" : "humanoid_leggings";
  return getMinecraftTexturePath(`textures/entity/equipment/${model}/${material}`, "latest");
};

async function resolveArmorPiece(
  { material, color = UNDYED_LEATHER, enchanted = false }: ArmorPieceInput,
  layer: 1 | 2,
  textures = getMinecraftTexturePath("textures")
): Promise<ArmorPiece> {
  const path = getArmorTexturePath(material, layer, textures);
  if (material !== "leather") return { texture: await readFile(`${path}.png`), enchanted };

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

// Hypixel's pack listing doesn't carry the Turbo Kart Racers pack, so it's copied in by hand
const KART_PACK = join(
  getAssetPath("resource-packs/turbo-kart-racers", "public"),
  "assets/minecraft"
);

// The kart is worn by an armor stand the rider sits on: the stand's mounted offset
// (1.975 × 0.75 blocks) less the player's riding offset (0.35), in pixels
const KART_MOUNT = -(1.975 * 0.75 - 0.35) * 16;

async function readPackFiles<T>(
  folder: string,
  extension: string,
  read: (path: string) => Promise<T>
) {
  const entries = await readdir(join(KART_PACK, folder), { recursive: true });
  const files = entries.filter((file) => file.endsWith(extension));
  const contents = await Promise.all(files.map((file) => read(join(KART_PACK, folder, file))));

  return Object.fromEntries(
    files.map((file, index) => [file.slice(0, -extension.length), contents[index]])
  );
}

async function loadKartLibrary(): Promise<ModelLibrary> {
  // Sentry skips 503s, so any failure but a missing pack has to stay a 500
  await access(KART_PACK).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") {
      throw new ORPCError("SERVICE_UNAVAILABLE", {
        message: "The Turbo Kart Racers pack isn't installed",
      });
    }

    throw error;
  });

  const [models, textures, mcmeta] = await Promise.all([
    readPackFiles("models", ".json", (path) => readFile(path, "utf8")),
    readPackFiles("textures", ".png", (path) => readFile(path)),
    readPackFiles("textures", ".png.mcmeta", (path) => readFile(path, "utf8")),
  ]);

  return new ModelLibrary({ models, textures, mcmeta });
}

interface KartScene {
  models: ModelInstance[];
  suit: Omit<ArmorInput, "helmet">;
}

function resolveKart(
  {
    kart,
    helmet,
    jacket,
    pants,
    shoes,
  }: Pick<KartRenderInput, "kart" | "helmet" | "jacket" | "pants" | "shoes">,
  seated: boolean
): KartScene {
  const models: ModelInstance[] = [
    { model: getKartModel(kart), bone: "root", display: "head", translation: [0, KART_MOUNT, 0] },
  ];

  const helmetModel = getHelmetModel(helmet);
  if (helmetModel) models.push({ model: helmetModel, bone: "head", display: "head" });

  const suit = {
    chestplate: parseSuitPiece(jacket, "JACKET"),
    leggings: parseSuitPiece(pants, "PANTS"),
    boots: parseSuitPiece(shoes, "SHOES"),
  };

  if (!seated && (helmetModel || Object.values(suit).some(Boolean))) {
    throw new ORPCError("BAD_REQUEST", { message: "A helmet or suit needs a uuid to wear it" });
  }

  return { models, suit };
}

interface KartRenderOptions extends Pick<
  KartRenderInput,
  "extruded" | "width" | "height" | "yaw" | "pitch"
> {
  player?: { skin: Uint8Array; slim: boolean; armor: Armor };
}

async function resolvePackArmor(pack: string, pieces: Omit<ArmorInput, "helmet">): Promise<Armor> {
  const textures = join(pack, "textures");
  const [chestplate, leggings, boots] = await Promise.all([
    pieces.chestplate && resolveArmorPiece(pieces.chestplate, 1, textures),
    pieces.leggings && resolveArmorPiece(pieces.leggings, 2, textures),
    pieces.boots && resolveArmorPiece(pieces.boots, 1, textures),
  ]);

  return { chestplate, leggings, boots };
}

function renderKart(
  library: ModelLibrary,
  { models }: KartScene,
  {
    player,
    extruded = false,
    width = KART_CAMERA.width,
    height = KART_CAMERA.height,
    yaw = KART_CAMERA.yaw,
    pitch = KART_CAMERA.pitch,
  }: KartRenderOptions
): Promise<Buffer> {
  const output = { width, height, yaw, pitch };

  if (!player) return renderScene(library, { models }, output);

  return renderScene(library, { player: { ...player, extruded, pose: "sit" }, models }, output);
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
