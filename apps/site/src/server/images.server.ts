/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { type ImageVariant, PoolBusyError } from "@statsify/profiles/pool";
import { cacheHeaders } from "~/lib/cache";
import { isUuid, normalizeUuid } from "@statsify/util/util";
import { join } from "node:path";
import { proxySkin } from "./skin.server";
import { readFile } from "node:fs/promises";
import { RENDER_QUEUE_LIMIT, renderPool } from "./render-pool.server";
import { redis } from "./redis.server";
import { repoRoot } from "./repo-root.server";
import { resolvePlayer } from "~/features/player/resolve";
import { rpcServerClient } from "./rpc.server";
import { setTimeout as sleep } from "node:timers/promises";
import type { Redis } from "ioredis";

const PLACEHOLDERS: Record<ImageVariant, string> = {
  og: "og-home.png",
  sig: "sig-placeholder.png",
  card: "card-placeholder.png",
};

// Each PNG takes about 300 KB of the leaderboard Redis.
const CACHE_TTL_SECONDS = 20;
// Outlasts the pool's 14-second render timeout, so waiters don't render too.
const LOCK_TTL_MS = 15_000;
const LOCK_POLL_MS = 100;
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
): Promise<Response> {
  if (!isUuid(uuidParam))
    return new Response(null, {
      status: 404,
      headers: cacheHeaders("max-age=300"),
    });
  const uuid = normalizeUuid(uuidParam);
  const policy = POLICIES[variant];

  try {
    const image = await renderPlayerImage({
      uuid,
      variant,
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

    throw error;
  }
}

// A miss that finds the lock taken waits, and draws only if that render fails.
async function renderPlayerImage({
  uuid,
  variant,
  ifNoneMatch,
}: {
  uuid: string;
  variant: ImageVariant;
  ifNoneMatch: string | null;
}): Promise<PlayerImage> {
  const identity = await resolvePlayer(uuid);
  if (!identity)
    return { kind: "placeholder", png: await placeholderImage(variant) };

  const { updatedAt } = identity;
  if (ifNoneMatch && matchesEtag(ifNoneMatch, formatImageEtag(updatedAt)))
    return { kind: "unchanged", updatedAt };

  const key = `site:image:${variant}:${identity.uuid}:${updatedAt}`;
  const lock = `${key}:lock`;
  const client = await redis();

  const cached = await client.getBuffer(key);
  if (cached) return { kind: "card", png: new Uint8Array(cached), updatedAt };

  const locked =
    (await client.set(lock, "1", "PX", LOCK_TTL_MS, "NX")) === "OK";

  if (!locked) {
    const waited = await waitForImage(client, key, lock);
    if (waited) return { kind: "card", png: new Uint8Array(waited), updatedAt };
  }

  try {
    const rendered = await renderCard(identity.uuid, variant, updatedAt);
    await client.set(key, Buffer.from(rendered), "EX", CACHE_TTL_SECONDS);
    return { kind: "card", png: rendered, updatedAt };
  } finally {
    if (locked) await client.del(lock);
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

  const image = await client.getBuffer(key);
  if (image) return image;

  return (await client.exists(lock))
    ? waitForImage(client, key, lock, deadline)
    : null;
}

async function renderCard(
  uuid: string,
  variant: ImageVariant,
  updatedAt: number,
): Promise<Uint8Array<ArrayBuffer>> {
  // Loading the player and skin takes a while, so a full queue answers busy
  // first.
  const renders = await renderPool();
  if (renders.pending + loading >= RENDER_QUEUE_LIMIT)
    throw new PoolBusyError();

  loading++;
  const [full, skin] = await Promise.all([
    rpcServerClient.player.full({ uuid }),
    fetchSkin(uuid),
  ]).finally(() => loading--);

  return renders.render({
    card: "general",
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
