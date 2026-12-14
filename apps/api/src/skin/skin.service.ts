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
import {
  WARLORDS_ARMOR,
  WARLORDS_HELMETS,
  WARLORDS_MOUNTS,
  getWarlordsWeaponModel,
} from "./warlords-cosmetics.ts";
import { getModelForClass } from "@typegoose/typegoose";
import { join } from "node:path";
import { getSmashHero } from "./smash-cosmetics.ts";
import {
  type Armor,
  type ArmorPiece,
  type ModelInstance,
  ModelLibrary,
  renderScene,
  renderSkin,
} from "@statsify/skin-renderer";
import type {
  ArmorInput,
  ArmorPieceInput,
  KartRenderInput,
  Skull,
  SkinRenderOptions,
  SmashRenderInput,
  WarlordsMountId,
  WarlordsMountRenderInput,
  WarlordsRenderInput,
  WarlordsWeaponRenderInput,
} from "@statsify/contract";
import type { RedisClient } from "#redis";
import { access, readFile, readdir } from "node:fs/promises";
import { secondsInDay } from "date-fns/constants";

const MOJANG_REQUEST_TIMEOUT = 5_000;

const HEAD_TTL_SECONDS = secondsInDay * 30;

const PRONE_POSE_YAW = -0.9;

const UNDYED_LEATHER = 0xa0_65_40;
const MODERN_ARMOR: ArmorPieceInput["material"][] = ["copper", "netherite"];

const readTexture = (name: string) => readFile(getMinecraftTexturePath(`textures/${name}.png`));

// This field is set by loadImage from `@statsify/rendering`
const imageData = (image: Image) => {
  const { _data: data } = image as unknown as { _data: Buffer };
  return data;
};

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

export class SkinService {
  readonly #libraries = new Map<ResourcePack, Promise<ModelLibrary>>();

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

  async getKartRender({
    uuid,
    kart,
    helmet,
    jacket,
    pants,
    shoes,
    extruded,
    width,
    height,
    yaw,
    pitch,
  }: KartRenderInput): Promise<Buffer> {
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

    if (!uuid && (helmetModel || Object.values(suit).some(Boolean))) {
      throw new ORPCError("BAD_REQUEST", { message: "A helmet or suit needs a uuid to wear it" });
    }

    const [{ library, armor }, player] = await Promise.all([
      this.#loadPack(KART_PACK, suit),
      uuid ? this.#getScenePlayer(uuid) : undefined,
    ]);

    return renderScene(
      library,
      { models, player: player && { ...player, armor, extruded, pose: "sit" } },
      { width, height, yaw, pitch }
    );
  }

  async getWarlordsRender({
    uuid,
    class: playerClass,
    helmet,
    armor,
    team,
    weapon,
    mount,
    extruded,
    ...camera
  }: WarlordsRenderInput): Promise<Buffer> {
    const models: ModelInstance[] = [
      { model: WARLORDS_HELMETS[playerClass][helmet][team], bone: "head", display: "head" },
    ];

    if (weapon !== undefined) {
      models.push({
        model: getWarlordsWeaponModel(weapon),
        bone: "rightHand",
        display: "thirdperson",
      });
    }

    const piece = WARLORDS_ARMOR[armor][team];
    const [pack, player, sceneMount] = await Promise.all([
      this.#loadPack(WARLORDS_PACK, { chestplate: piece, leggings: piece, boots: piece }),
      this.#getScenePlayer(uuid),
      mount && loadMount(mount),
    ]);

    return renderScene(
      pack.library,
      { models, mount: sceneMount, player: { ...player, armor: pack.armor, extruded } },
      camera
    );
  }

  async getWarlordsMountRender({ mount, ...camera }: WarlordsMountRenderInput): Promise<Buffer> {
    const [{ library }, sceneMount] = await Promise.all([
      this.#loadPack(WARLORDS_PACK, {}),
      loadMount(mount),
    ]);

    return renderScene(library, { models: [], mount: sceneMount }, camera);
  }

  async getWarlordsWeaponRender({ weapon, ...camera }: WarlordsWeaponRenderInput): Promise<Buffer> {
    const model = getWarlordsWeaponModel(weapon);
    const { library } = await this.#loadPack(WARLORDS_PACK, {});

    return renderScene(library, { models: [{ model, bone: "root" }] }, camera);
  }

  async getSmashRender({ hero, master, ...camera }: SmashRenderInput): Promise<Buffer> {
    const { skinColor, head, held, framesHeld, ...suit } = getSmashHero(hero, master);

    const [{ library, armor }, skin] = await Promise.all([
      this.#loadPack(SMASH_PACK, suit),
      drawHeroSkin(skinColor),
    ]);

    const models: ModelInstance[] = [
      { model: head, bone: "head", display: "head" },
      { model: held, bone: "rightHand", display: "thirdperson", framed: framesHeld },
    ];

    // Every lobby stand's skin uses the classic arms
    const player = { skin, slim: false, extruded: false, armor };

    return renderScene(library, { player, models }, camera);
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

  async #getScenePlayer(uuid: string) {
    const { skinUrl, slim } = await this.getSkin(uuid);
    const player = await this.#resolveSkin(skinUrl, slim);
    return { skin: imageData(player.skin), slim: player.slim };
  }

  async #loadPack(pack: ResourcePack, suit: Omit<ArmorInput, "helmet">) {
    let library = this.#libraries.get(pack);

    if (!library) {
      library = loadPackLibrary(pack).catch((error) => {
        this.#libraries.delete(pack);
        throw error;
      });

      this.#libraries.set(pack, library);
    }

    return { library: await library, armor: await resolvePackArmor(pack, suit) };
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

interface ResourcePack {
  name: string;
  path: string;
}

const resourcePack = (name: string, folder: string): ResourcePack => ({
  name,
  path: join(getAssetPath(`resource-packs/${folder}`, "public"), "assets/minecraft"),
});

const KART_PACK = resourcePack("Turbo Kart Racers", "turbo-kart-racers");
const WARLORDS_PACK = resourcePack("Warlords", "warlords");
const SMASH_PACK = resourcePack("Smash Heroes", "smash");
// minecraft-textures has a newer horse armor layout than the 1.8.9 one mounts draw
const VANILLA_PACK = resourcePack("Minecraft 1.8.9", "vanilla-1.8.9");

// The kart is worn by an armor stand the rider sits on: the stand's mounted offset
// (1.975 × 0.75 blocks) less the player's riding offset (0.35), in pixels
const KART_MOUNT = -(1.975 * 0.75 - 0.35) * 16;

async function readPackFiles<T>(
  pack: ResourcePack,
  folder: string,
  extension: string,
  read: (path: string) => Promise<T>
) {
  const entries = await readdir(join(pack.path, folder), { recursive: true });
  const files = entries.filter((file) => file.endsWith(extension));
  const contents = await Promise.all(files.map((file) => read(join(pack.path, folder, file))));

  return Object.fromEntries(
    files.map((file, index) => [file.slice(0, -extension.length), contents[index]])
  );
}

async function assertInstalled(pack: ResourcePack) {
  await access(pack.path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") {
      throw new ORPCError("SERVICE_UNAVAILABLE", {
        message: `The ${pack.name} pack isn't installed`,
      });
    }

    throw error;
  });
}

async function loadPackLibrary(pack: ResourcePack): Promise<ModelLibrary> {
  await assertInstalled(pack);

  const [models, textures, mcmeta] = await Promise.all([
    readPackFiles(pack, "models", ".json", (path) => readFile(path, "utf8")),
    readPackFiles(pack, "textures", ".png", (path) => readFile(path)),
    readPackFiles(pack, "textures", ".png.mcmeta", (path) => readFile(path, "utf8")),
  ]);

  return new ModelLibrary({ models, textures, mcmeta });
}

async function resolvePackArmor(
  pack: ResourcePack,
  pieces: Omit<ArmorInput, "helmet">
): Promise<Armor> {
  const textures = join(pack.path, "textures");
  const [chestplate, leggings, boots] = await Promise.all([
    pieces.chestplate && resolveArmorPiece(pieces.chestplate, 1, textures),
    pieces.leggings && resolveArmorPiece(pieces.leggings, 2, textures),
    pieces.boots && resolveArmorPiece(pieces.boots, 1, textures),
  ]);

  return { chestplate, leggings, boots };
}

async function loadMount(mount: WarlordsMountId) {
  await assertInstalled(VANILLA_PACK);

  const { entity, textures } = WARLORDS_MOUNTS[mount];
  const horse = join(VANILLA_PACK.path, "textures/entity/horse");
  const layers = await Promise.all(
    textures.map((texture) => readFile(join(horse, `${texture}.png`)))
  );

  return { entity, textures: layers };
}

function drawHeroSkin(color: number) {
  const canvas = createCanvas(64, 64);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  ctx.fillRect(0, 0, 64, 64);
  return canvas.toBuffer("png");
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
