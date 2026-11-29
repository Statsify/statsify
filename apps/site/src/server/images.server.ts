/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import {
  type CardChoice,
  type ImageVariant,
  PoolBusyError,
} from "@statsify/profiles/pool";
import { ORPCError } from "@orpc/client";
import { unfurlCard } from "~/features/game/game-data";
import { cacheHeaders } from "~/lib/cache";
import { isUuid, normalizeUuid } from "@statsify/util/util";
import { join } from "node:path";
import { proxySkin } from "./skin.server";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  RENDER_QUEUE_LIMIT,
  RENDER_TIMEOUT_MS,
  renderPool,
} from "./render-pool.server";
import { redis } from "./redis.server";
import { repoRoot } from "./repo-root.server";
import { resolvePlayer } from "~/features/player/resolve";
import { rpcServerClient } from "./rpc.server";
import { setTimeout as sleep } from "node:timers/promises";
import type { Redis } from "ioredis";

/**
 * A game page's unfurl: the game's `PlayerStats` key, its `?mode=`, `?submode=`
 * and `?period=`, `null` for the page's
 * first mode, the mode's first submode and the first period.
 */
export interface GameImage {
  game: string;
  mode: string | null;
  submode: string | null;
  period: string | null;
}

/**
 * What a game or mode in an image URL can look like (`bedwars`, `4v4`,
 * `oneBlock`, `ARENA_BRAWL`); the API decides the rest.
 */
const GAME_PARAM = /^\w{1,32}$/;

/**
 * `/og`'s `?game=`, `?mode=`, `?submode=` and `?period=`: `undefined` for the
 * general card, `null` for a value that
 * can't name a page.
 */
export function gameImageOf(
  search: URLSearchParams,
): GameImage | null | undefined {
  const game = search.get("game");
  const mode = search.get("mode");
  const submode = search.get("submode");
  const period = search.get("period");
  if (game === null)
    return mode === null && submode === null && period === null
      ? undefined
      : null;
  const named = (value: string | null) =>
    value === null || GAME_PARAM.test(value);
  return GAME_PARAM.test(game) && named(mode) && named(submode) && named(period)
    ? { game, mode, submode, period }
    : null;
}

/** The game or mode an image URL names has no page on the site. */
class GameImageNotFoundError extends Error {
  public constructor() {
    super("No game page for this image");
    this.name = "GameImageNotFoundError";
  }
}

const PLACEHOLDERS: Record<ImageVariant, string> = {
  og: "og-home.png",
  sig: "sig-placeholder.png",
  card: "card-placeholder.png",
};

// Each PNG takes about 300 KB of the leaderboard Redis.
const CACHE_TTL_SECONDS = 20;
// Outlasts the owner's slowest path: 5 s for the player and skin, the render,
// and 1 s to cache it.
const LOCK_TTL_MS = 5000 + RENDER_TIMEOUT_MS + 1000;
const LOCK_POLL_MS = 100;
// Frees the lock only while it holds the owner's token, so a late owner can't
// free the next one's.
const RELEASE_LOCK = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`;

const NO_STORE = { "Cache-Control": "no-store" };

interface ImagePolicy {
  image: Record<string, string>;
  // Discord and forums cache whatever they get, so a placeholder expires fast.
  placeholder: Record<string, string>;
}

// The page's `og:image` carries `?v=<updatedAt>`, so a refresh changes the URL.
const UNFURL_POLICY: ImagePolicy = {
  image: cacheHeaders("max-age=600, stale-while-revalidate=3600"),
  placeholder: cacheHeaders("max-age=60"),
};

// Browsers keep a signature ten minutes, since a forum thread shows many.
const SIGNATURE_POLICY: ImagePolicy = {
  image: {
    "Cache-Control": "public, max-age=600",
    "CDN-Cache-Control": "max-age=3600, stale-while-revalidate=86400",
  },
  placeholder: {
    "Cache-Control": "public, max-age=60",
    "CDN-Cache-Control": "max-age=60",
  },
};

const POLICIES: Record<ImageVariant, ImagePolicy> = {
  og: UNFURL_POLICY,
  sig: SIGNATURE_POLICY,
  card: SIGNATURE_POLICY,
};

class SkinUnavailableError extends Error {
  public constructor(public readonly status: number) {
    super(`Skin render responded with ${status}`);
    this.name = "SkinUnavailableError";
  }
}

type PlayerImage =
  | { kind: "card"; png: Uint8Array<ArrayBuffer>; updatedAt: number }
  | { kind: "unchanged"; updatedAt: number }
  | { kind: "placeholder"; png: Uint8Array<ArrayBuffer> };

let loading = 0;
const placeholders = new Map<ImageVariant, Promise<Uint8Array<ArrayBuffer>>>();

const NOT_FOUND_HEADERS = cacheHeaders("max-age=300");

const formatImageEtag = (updatedAt: number) => `"${updatedAt}"`;

const matchesEtag = (ifNoneMatch: string, etag: string) =>
  ifNoneMatch
    .split(",")
    .some((candidate) => candidate.trim().replace(/^W\//, "") === etag);

// Some forum image proxies don't follow redirects, so no UUID spelling
// redirects.
export async function playerImageResponse(
  request: Request,
  uuidParam: string,
  variant: ImageVariant,
  game?: GameImage,
): Promise<Response> {
  if (!isUuid(uuidParam))
    return new Response(null, { status: 404, headers: NOT_FOUND_HEADERS });
  const uuid = normalizeUuid(uuidParam);
  const policy = POLICIES[variant];

  try {
    const image = await renderPlayerImage({
      uuid,
      variant,
      game,
      ifNoneMatch: request.headers.get("If-None-Match"),
    });

    switch (image.kind) {
      case "placeholder":
        return png(image.png, policy.placeholder);
      case "unchanged":
        return new Response(null, {
          status: 304,
          headers: { ...policy.image, ETag: formatImageEtag(image.updatedAt) },
        });
      case "card":
        return png(image.png, {
          ...policy.image,
          ETag: formatImageEtag(image.updatedAt),
        });
    }
  } catch (error) {
    if (error instanceof PoolBusyError) {
      return new Response(null, {
        status: 503,
        headers: { "Retry-After": String(error.retryAfter), ...NO_STORE },
      });
    }

    if (error instanceof SkinUnavailableError)
      return new Response(null, { status: 502, headers: NO_STORE });
    if (error instanceof GameImageNotFoundError)
      return new Response(null, { status: 404, headers: NOT_FOUND_HEADERS });

    throw error;
  }
}

// A miss that finds the lock taken waits, and draws only if that render fails.
async function renderPlayerImage({
  uuid,
  variant,
  game,
  ifNoneMatch,
}: {
  uuid: string;
  variant: ImageVariant;
  game?: GameImage;
  ifNoneMatch: string | null;
}): Promise<PlayerImage> {
  const identity = await resolvePlayer(uuid);
  if (!identity)
    return { kind: "placeholder", png: await placeholderImage(variant) };

  const { updatedAt } = identity;
  if (ifNoneMatch && matchesEtag(ifNoneMatch, formatImageEtag(updatedAt)))
    return { kind: "unchanged", updatedAt };

  // A submode joins its mode as the catalog writes a place (`zombies.deadEnd`)
  // and a period follows an `@`
  // (`SKYWARS@weekly`), so a page without either keeps its key.
  const card = game
    ? `${game.game}:${game.mode ?? ""}${game.submode === null ? "" : `.${game.submode}`}${game.period === null ? "" : `@${game.period}`}:`
    : "";
  const key = `site:image:${variant}:${card}${identity.uuid}:${updatedAt}`;
  const lock = `${key}:lock`;
  const client = await redis();

  const cached = await client.getBuffer(key);
  if (cached) return { kind: "card", png: new Uint8Array(cached), updatedAt };

  const token = randomUUID();
  const takeLock = async () =>
    (await client.set(lock, token, "PX", LOCK_TTL_MS, "NX")) === "OK";

  if (!(await takeLock())) {
    const waited = await waitForImage(client, key, lock);
    if (waited) return { kind: "card", png: new Uint8Array(waited), updatedAt };
    // The owner failed or ran out of time: render as the next owner, or answer
    // busy rather than render unlocked.
    if (!(await takeLock())) throw new PoolBusyError();
  }

  try {
    const rendered = await renderCard(identity.uuid, variant, updatedAt, game);
    await client.set(key, Buffer.from(rendered), "EX", CACHE_TTL_SECONDS);
    return { kind: "card", png: rendered, updatedAt };
  } finally {
    await client.eval(RELEASE_LOCK, 1, lock, token);
  }
}

// Discord caches error responses, so an unknown name gets the placeholder.
export async function playerImageByName(name: string): Promise<Response> {
  const identity = await resolvePlayer(name);

  if (!identity)
    return png(await placeholderImage("og"), UNFURL_POLICY.placeholder);

  return new Response(null, {
    status: 301,
    headers: {
      Location: `/og/${identity.uuid}.png`,
      ...cacheHeaders("max-age=600"),
    },
  });
}

function placeholderImage(
  variant: ImageVariant,
): Promise<Uint8Array<ArrayBuffer>> {
  let image = placeholders.get(variant);

  if (!image) {
    image = readFile(
      join(repoRoot(), "apps/site/public/images", PLACEHOLDERS[variant]),
    ).then((file) => new Uint8Array(file));
    placeholders.set(variant, image);
  }

  return image;
}

const png = (bytes: Uint8Array<ArrayBuffer>, headers: Record<string, string>) =>
  new Response(bytes, { headers: { "Content-Type": "image/png", ...headers } });

async function waitForImage(
  client: Redis,
  key: string,
  lock: string,
  deadline = Date.now() + LOCK_TTL_MS,
): Promise<Buffer | null> {
  if (Date.now() >= deadline) return null;
  await sleep(LOCK_POLL_MS);

  // The lock first: the owner writes the PNG before freeing it, so a free lock
  // with no PNG means none is coming.
  const held = await client.exists(lock);
  const image = await client.getBuffer(key);
  if (image) return image;

  return held ? waitForImage(client, key, lock, deadline) : null;
}

// The API checks the game and mode, so an unfurl exists exactly when the page
// does.
async function gameCard(
  uuid: string,
  { game, mode, submode, period }: GameImage,
): Promise<CardChoice> {
  const page = await rpcServerClient.player
    .game({
      uuid,
      game,
      mode: mode ?? undefined,
      submode: submode ?? undefined,
      period: period ?? undefined,
    })
    .catch((error: unknown) => {
      if (
        error instanceof ORPCError &&
        (error.code === "NOT_FOUND" || error.code === "BAD_REQUEST")
      ) {
        throw new GameImageNotFoundError();
      }

      throw error;
    });

  return unfurlCard(page);
}

async function renderCard(
  uuid: string,
  variant: ImageVariant,
  updatedAt: number,
  game?: GameImage,
): Promise<Uint8Array<ArrayBuffer>> {
  // Loading the player and skin takes a while, so a full queue answers busy
  // first.
  const renders = await renderPool();
  if (renders.pending + loading >= RENDER_QUEUE_LIMIT)
    throw new PoolBusyError();

  loading++;
  // The game check, the player and the skin are independent, so they load
  // together.
  const loads = [
    game ? gameCard(uuid, game) : { card: "general" as const },
    rpcServerClient.player.full({ uuid }),
    fetchSkin(uuid),
  ] as const;
  // A failed load keeps the slot until the others settle, since they still run.
  await Promise.allSettled(loads);
  loading--;
  const [card, full, skin] = await Promise.all(loads);

  return renders.render({
    ...card,
    variant,
    player: full.player,
    guild: full.guild,
    updatedAt,
    skin,
  });
}

async function fetchSkin(uuid: string): Promise<Uint8Array> {
  const response = await proxySkin(
    "/skin/stored",
    new URLSearchParams({ uuid }),
  );
  if (!response.ok) throw new SkinUnavailableError(response.status);
  return new Uint8Array(await response.arrayBuffer());
}
