/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { ORPCError } from "@orpc/server";
import { PlayerNotFoundException } from "@statsify/api-client";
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
import { access, readFile, readdir } from "node:fs/promises";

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
  readonly #libraries = new Map<ResourcePack, Promise<ModelLibrary>>();

  readonly #skinModel = getModelForClass(Skin);

  async getHead(uuid: string, size: number): Promise<Buffer> {
    const skin = await this.getSkin(uuid)
      .then(({ skinUrl }) => this.#getSkinTexture(skinUrl))
      .then(loadImage)
      .catch(async () => loadImage(await this.#getSkinTexture()));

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

    const [skinTexture, capeTexture, glint] = await Promise.all([
      this.#getSkinTexture(skin.skinUrl),
      cape && skin.capeUrl ? this.#requestTexture(skin.capeUrl) : undefined,
      enchanted ? readTexture("misc/enchanted_item_glint") : undefined,
    ]);

    return renderSkin(skinTexture, skin.slim ?? false, extruded, {
      yaw: yaw ?? (pose === "swim" || pose === "fly" ? PRONE_POSE_YAW : undefined),
      pose,
      armor: resolvedArmor,
      glint,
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
    ...camera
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
      camera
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

  #getSkinTexture(skinUrl?: string): Promise<Buffer> {
    return skinUrl ? this.#requestTexture(skinUrl) : readTexture("entity/steve");
  }

  async #resolveArmor({ helmet, ...suit }: ArmorInput): Promise<Armor> {
    const [helmetPiece, armor] = await Promise.all([
      this.#resolveHelmet(helmet),
      resolveSuit(suit),
    ]);

    return { ...armor, helmet: helmetPiece };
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

  async #getScenePlayer(uuid: string) {
    const { skinUrl, slim } = await this.getSkin(uuid);
    return { skin: await this.#getSkinTexture(skinUrl), slim: slim ?? false };
  }

  async #loadPack(pack: ResourcePack, suit: Suit) {
    let library = this.#libraries.get(pack);

    if (!library) {
      library = loadPackLibrary(pack).catch((error) => {
        this.#libraries.delete(pack);
        throw error;
      });

      this.#libraries.set(pack, library);
    }

    return { library: await library, armor: await resolveSuit(suit, join(pack.path, "textures")) };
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
  layer: 1 | 2,
  textures = getMinecraftTexturePath("textures")
): Promise<ArmorPiece> {
  const path = join(textures, `models/armor/${material}_layer_${layer}`);
  if (material !== "leather") return { texture: await readFile(`${path}.png`), enchanted };

  const [texture, overlay] = await Promise.all([
    readFile(`${path}.png`),
    readFile(`${path}_overlay.png`),
  ]);

  return { texture, enchanted, color, overlay };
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

async function loadPackLibrary(pack: ResourcePack): Promise<ModelLibrary> {
  await access(pack.path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") {
      throw new ORPCError("SERVICE_UNAVAILABLE", {
        message: `The ${pack.name} pack isn't installed`,
      });
    }

    throw error;
  });

  const [models, textures, mcmeta] = await Promise.all([
    readPackFiles(pack, "models", ".json", (path) => readFile(path, "utf8")),
    readPackFiles(pack, "textures", ".png", (path) => readFile(path)),
    readPackFiles(pack, "textures", ".png.mcmeta", (path) => readFile(path, "utf8")),
  ]);

  return new ModelLibrary({ models, textures, mcmeta });
}

type Suit = Omit<ArmorInput, "helmet">;

async function resolveSuit(suit: Suit, textures?: string): Promise<Armor> {
  const [chestplate, leggings, boots] = await Promise.all([
    suit.chestplate && resolveArmorPiece(suit.chestplate, 1, textures),
    suit.leggings && resolveArmorPiece(suit.leggings, 2, textures),
    suit.boots && resolveArmorPiece(suit.boots, 1, textures),
  ]);

  return { chestplate, leggings, boots };
}

async function loadMount(mount: WarlordsMountId) {
  const { entity, textures } = WARLORDS_MOUNTS[mount];
  const layers = await Promise.all(
    textures.map((texture) => readTexture(`entity/horse/${texture}`))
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
