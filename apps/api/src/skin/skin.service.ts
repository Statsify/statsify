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
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PlayerNotFoundException } from "@statsify/api-client";
import { Redis } from "ioredis";
import { Skin } from "@statsify/schemas";
import { IMAGE_DOWNLOAD_TIMEOUT, createCanvas, loadImage } from "@statsify/rendering";
import { fetch } from "undici";
import { getAssetPath, getMinecraftTexturePath } from "@statsify/assets";
import { keepAliveAgent } from "#hypixel";
import { getHelmetModel, getKartModel, parseSuitPiece } from "./kart-cosmetics.js";
import {
  type WarlordsMount,
  getWarlordsArmor,
  getWarlordsHelmetModel,
  getWarlordsMount,
  getWarlordsWeaponModel,
} from "./warlords-cosmetics.js";
import { join } from "node:path";
import { type SmashHero, getSmashHero } from "./smash-cosmetics.js";
import {
  type Armor,
  type ArmorPiece,
  type ModelInstance,
  ModelLibrary,
  type SceneMount,
  renderScene,
  renderSkin,
} from "@statsify/skin-renderer";
import {
  type ArmorDto,
  type ArmorPieceDto,
  KART_CAMERA,
  type KartRenderDto,
  SMASH_CAMERA,
  type SKULLS,
  type SkinRenderDto,
  type SmashRenderDto,
  WARLORDS_CAMERA,
  type WarlordsRenderDto,
} from "#dtos";
import type { ReturnModelType } from "@typegoose/typegoose";
import { access, readFile, readdir } from "node:fs/promises";

const MOJANG_REQUEST_TIMEOUT = 5_000;

@Injectable()
export class SkinService {
  // oxlint-disable-next-line statsify-style/no-process-state -- GPU resources can't be shared
  private readonly libraries = new Map<ResourcePack, Promise<ModelLibrary>>();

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

    const [{ skin: image }, capeTexture] = await Promise.all([
      this.resolveSkin(skin.skinUrl, skin.slim),
      cape && skin.capeUrl ? this.requestTexture(skin.capeUrl) : undefined,
    ]);

    return renderSkin(imageData(image), skin.slim ?? false, extruded, {
      yaw,
      pose,
      armor: resolvedArmor,
      glint: GLINT,
      cape: capeTexture,
    });
  }

  async getKartRender({ uuid, ...options }: KartRenderDto): Promise<Buffer> {
    const kart = resolveKart(options, uuid !== undefined);

    const library = this.getLibrary(KART_PACK);
    const [loaded, player, armor] = await Promise.all([
      library,
      uuid ? this.getScenePlayer(uuid) : undefined,
      // The armor waits on the library so a missing pack answers 503, not ENOENT
      library.then(() => resolvePackArmor(KART_PACK, kart.suit)),
    ]);

    return renderKart(loaded, kart, {
      ...options,
      player: player && { ...player, armor },
    });
  }

  async getWarlordsRender({ uuid, ...options }: WarlordsRenderDto): Promise<Buffer> {
    const warlords = resolveWarlords(options, uuid !== undefined);
    const { armor: piece } = warlords;
    const suit = { chestplate: piece, leggings: piece, boots: piece };

    const library = this.getLibrary(WARLORDS_PACK);
    const [loaded, player, armor, mount] = await Promise.all([
      library,
      uuid ? this.getScenePlayer(uuid) : undefined,
      // The armor waits on the library so a missing pack answers 503, not ENOENT
      library.then(() => resolvePackArmor(WARLORDS_PACK, suit)),
      warlords.mount && loadMount(warlords.mount),
    ]);

    return renderWarlords(loaded, warlords, {
      ...options,
      player: player && { ...player, armor },
      mount,
    });
  }

  async getSmashRender({ hero, master, ...options }: SmashRenderDto): Promise<Buffer> {
    const smash = resolveSmash(hero, master);

    const library = this.getLibrary(SMASH_PACK);
    const [loaded, skin, armor] = await Promise.all([
      library,
      drawHeroSkin(smash.skinColor),
      // The armor waits on the library so a missing pack answers 503, not ENOENT
      library.then(() => resolvePackArmor(SMASH_PACK, smash)),
    ]);

    return renderSmash(loaded, smash, { ...options, skin, armor });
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
      head = await this.requestTexture(`https://textures.minecraft.net/texture/${hash}`);

      // The hash pins the image, so this expiry only bounds how many heads Redis keeps
      await this.redis.set(key, head, "EX", 60 * 60 * 24 * 30);
    }

    return { texture: head, enchanted: false, skull: true };
  }

  private async getScenePlayer(uuid: string): Promise<PlayerSkin> {
    const { skinUrl, slim } = await this.getSkin(uuid);
    const player = await this.resolveSkin(skinUrl, slim);
    return { skin: imageData(player.skin), slim: player.slim };
  }

  // Forgets a failed load, so a pack copied in after startup is picked up without a restart
  private getLibrary(pack: ResourcePack) {
    let library = this.libraries.get(pack);

    if (!library) {
      library = loadPackLibrary(pack).catch((error) => {
        this.libraries.delete(pack);
        throw error;
      });

      this.libraries.set(pack, library);
    }

    return library;
  }

  private async requestTexture(url: string) {
    const response = await fetch(url.replace(/^http:/, "https:"), {
      dispatcher: keepAliveAgent,
      signal: AbortSignal.timeout(IMAGE_DOWNLOAD_TIMEOUT),
    });

    if (response.status === 404) throw new NotFoundException("texture");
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

// 1.8 has no copper or netherite armor, and the latest client draws it in 1.8's layout
const MODERN_ARMOR: ArmorPieceDto["material"][] = ["copper", "netherite"];

const getArmorTexturePath = (
  material: ArmorPieceDto["material"],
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
  { material, color = UNDYED_LEATHER, enchanted = false }: ArmorPieceDto,
  layer: 1 | 2,
  textures = getMinecraftTexturePath("textures")
): Promise<ArmorPiece> {
  const path = getArmorTexturePath(material, layer, textures);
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

interface ResourcePack {
  name: string;
  path: string;
}

// Hypixel's pack listing only carries SkyBlock's pack, so game packs are copied in by hand
const resourcePack = (name: string, folder: string): ResourcePack => ({
  name,
  path: join(getAssetPath(`resource-packs/${folder}`, "public"), "assets/minecraft"),
});

const KART_PACK = resourcePack("Turbo Kart Racers", "turbo-kart-racers");
const WARLORDS_PACK = resourcePack("Warlords", "warlords");
const SMASH_PACK = resourcePack("Smash Heroes", "smash");
// The 1.8.9 client's own textures for what no game pack draws, such as mounts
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

// Sentry skips 503s, so any failure but a missing pack has to stay a 500
async function assertInstalled(pack: ResourcePack) {
  await access(pack.path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") {
      throw new ServiceUnavailableException(`The ${pack.name} pack isn't installed`);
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

interface KartScene {
  models: ModelInstance[];
  suit: Omit<ArmorDto, "helmet">;
}

function resolveKart(
  {
    kart,
    helmet,
    jacket,
    pants,
    shoes,
  }: Pick<KartRenderDto, "kart" | "helmet" | "jacket" | "pants" | "shoes">,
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
    throw new BadRequestException("A helmet or suit needs a uuid to wear it");
  }

  return { models, suit };
}

interface PlayerSkin {
  skin: Uint8Array;
  slim: boolean;
}

interface ArmoredPlayer extends PlayerSkin {
  armor: Armor;
}

interface KartRenderOptions extends Pick<
  KartRenderDto,
  "extruded" | "width" | "height" | "yaw" | "pitch"
> {
  player?: ArmoredPlayer;
}

async function resolvePackArmor(
  pack: ResourcePack,
  pieces: Omit<ArmorDto, "helmet">
): Promise<Armor> {
  const textures = join(pack.path, "textures");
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

interface WarlordsScene {
  models: ModelInstance[];
  armor?: ArmorPieceDto;
  mount?: WarlordsMount;
}

function resolveWarlords(
  cosmetics: Pick<WarlordsRenderDto, "class" | "helmet" | "armor" | "team" | "weapon" | "mount">,
  withPlayer: boolean
): WarlordsScene {
  const { class: playerClass, helmet = 0, armor = 0, team = "blue", weapon } = cosmetics;
  const weaponModel = weapon === undefined ? undefined : getWarlordsWeaponModel(weapon);
  const mount = cosmetics.mount === undefined ? undefined : getWarlordsMount(cosmetics.mount);

  if (!withPlayer) {
    const worn = [cosmetics.class, cosmetics.helmet, cosmetics.armor, cosmetics.team];
    if (worn.some((value) => value !== undefined)) {
      throw new BadRequestException("A class, helmet, armor or team needs a uuid to wear it");
    }

    if (weaponModel && mount) {
      throw new BadRequestException("A weapon needs a uuid to hold it on a mount");
    }

    if (mount) return { models: [], mount };

    if (!weaponModel) {
      throw new BadRequestException("A render without a uuid needs a weapon or a mount");
    }

    return { models: [{ model: weaponModel, bone: "root" }] };
  }

  if (playerClass === undefined) {
    throw new BadRequestException("A player render needs the player's class");
  }

  const models: ModelInstance[] = [
    { model: getWarlordsHelmetModel(playerClass, helmet, team), bone: "head", display: "head" },
  ];

  if (weaponModel) models.push({ model: weaponModel, bone: "rightHand", display: "thirdperson" });

  return { models, armor: getWarlordsArmor(armor, team), mount };
}

interface WarlordsRenderOptions extends Pick<
  WarlordsRenderDto,
  "extruded" | "width" | "height" | "yaw" | "pitch"
> {
  player?: ArmoredPlayer;
  mount?: SceneMount;
}

async function loadMount({ entity, textures }: WarlordsMount): Promise<SceneMount> {
  await assertInstalled(VANILLA_PACK);

  const horse = join(VANILLA_PACK.path, "textures/entity/horse");

  const layers = await Promise.all(
    textures.map((texture) => readFile(join(horse, `${texture}.png`)))
  );

  return { entity, textures: layers };
}

function renderWarlords(
  library: ModelLibrary,
  { models }: WarlordsScene,
  { player, mount, extruded = false, ...camera }: WarlordsRenderOptions
): Promise<Buffer> {
  let defaults = WARLORDS_CAMERA.weapon;
  if (player) defaults = WARLORDS_CAMERA.player;
  if (mount) defaults = WARLORDS_CAMERA.mount;

  const output = {
    width: camera.width ?? defaults.width,
    height: camera.height ?? defaults.height,
    yaw: camera.yaw ?? defaults.yaw,
    pitch: camera.pitch ?? defaults.pitch,
  };

  const scene = { models, mount };

  if (!player) return renderScene(library, scene, output);

  return renderScene(library, { ...scene, player: { ...player, extruded } }, output);
}

interface SmashScene extends Pick<SmashHero, "skinColor" | "chestplate" | "leggings" | "boots"> {
  models: ModelInstance[];
}

function resolveSmash(hero: string, master = false): SmashScene {
  const { head, held, framesHeld, ...worn } = getSmashHero(hero, master);

  return {
    ...worn,
    models: [
      { model: head, bone: "head", display: "head" },
      { model: held, bone: "rightHand", display: "thirdperson", framed: framesHeld },
    ],
  };
}

function drawHeroSkin(color: number) {
  const canvas = createCanvas(64, 64);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  ctx.fillRect(0, 0, 64, 64);
  return canvas.toBuffer("png");
}

type SmashRenderOptions = Pick<SmashRenderDto, "width" | "height" | "yaw" | "pitch"> &
  Pick<ArmoredPlayer, "skin" | "armor">;

function renderSmash(
  library: ModelLibrary,
  { models }: SmashScene,
  {
    skin,
    armor,
    width = SMASH_CAMERA.width,
    height = SMASH_CAMERA.height,
    yaw = SMASH_CAMERA.yaw,
    pitch = SMASH_CAMERA.pitch,
  }: SmashRenderOptions
): Promise<Buffer> {
  const player = {
    skin,
    // Every lobby stand's skin uses the classic arms
    slim: false,
    extruded: false,
    armor,
    pose: "standing",
  } as const;

  return renderScene(library, { player, models }, { width, height, yaw, pitch });
}

interface MojangProfile {
  id: string;
  name: string;
  legacy?: true;
  demo?: true;
}
