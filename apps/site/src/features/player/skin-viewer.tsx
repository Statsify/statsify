/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

/* eslint-disable jsx-a11y/prefer-tag-over-role -- the turn is a slider on the
 * model itself, which is what's dragged,
   and it wraps round past 359; a range input can be neither. */

import { Box } from "~/components/ui/box";
import { Button } from "~/components/ui/button";
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "~/lib/util";
import { useRevealOnOpen } from "./share-panel";
import { useTranslation } from "react-i18next";
import type { SkinMessenger } from "@statsify/skin-renderer/wasm";

// Screen pixels per skin pixel.
const SCALE = 8;
const STEP = 15;
const DRAG = 0.6;
// The stage's w-64 h-80, in CSS pixels rather than device pixels.
const [CANVAS_WIDTH, CANVAS_HEIGHT] = [256, 320];
const ARROW_TURNS: Record<string, number> = {
  ArrowRight: STEP,
  ArrowUp: STEP,
  ArrowLeft: -STEP,
  ArrowDown: -STEP,
};

interface Texture {
  src: string;
  bytes: Uint8Array;
  slim: boolean;
  // A 64×32 skin from before 1.8, whose left limbs mirror the right ones.
  legacy: boolean;
}

// The renderer's event loop can only start once per page.
let messenger: Promise<typeof SkinMessenger> | undefined;

function loadMessenger() {
  messenger ??= import("@statsify/skin-renderer/wasm")
    .then(async (wasm) => {
      await wasm.default();
      return wasm;
    })
    .then(
      ({ SkinMessenger, SkinRenderer }) => {
        new SkinRenderer().run();
        return SkinMessenger;
      },
      (error: unknown) => {
        messenger = undefined;
        throw error;
      },
    );

  return messenger;
}

// A browser can have WebGPU with no adapter, and then the renderer uses WebGL.
async function canDraw3d() {
  if (typeof WebAssembly !== "object") return false;
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  return (
    !!adapter || document.createElement("canvas").getContext("webgl2") !== null
  );
}

// The camera turns the opposite way to the model.
const cameraYaw = (yaw: number) => (-yaw * Math.PI) / 180;

function useRenderer(
  canvasId: string,
  texture: Texture | undefined,
  yaw: number,
) {
  const [renderer, setRenderer] = useState<typeof SkinMessenger>();
  const [drawn, setDrawn] = useState(false);
  const latestYaw = useRef(yaw);

  // The renderer downloads beside the texture, as the slower of the two.
  useEffect(() => {
    let active = true;

    canDraw3d()
      .then((can) => (can ? loadMessenger() : undefined))
      .then(
        // The messenger is a class, which setState would call as an updater.
        (messenger) => active && setRenderer(() => messenger),
        (error: unknown) => {
          if (active) throw error;
        },
      );

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!renderer || !texture) return;
    let active = true;

    renderer.registerCanvas(canvasId);
    renderer
      .renderSkin(canvasId, texture.bytes, texture.slim, true, {
        yaw: cameraYaw(latestYaw.current),
      })
      .then(
        () => active && setDrawn(true),
        (error: unknown) => {
          // Unmounting unregisters the canvas, which fails its render.
          if (active) throw error;
        },
      );

    return () => {
      active = false;
      renderer.unregisterCanvas(canvasId);
      setDrawn(false);
    };
  }, [renderer, canvasId, texture]);

  useEffect(() => {
    latestYaw.current = yaw;
    // `drawn` is a dependency so a drag during loading reaches the revealed
    // frame.
    renderer?.setYaw(canvasId, cameraYaw(yaw));
  }, [renderer, canvasId, drawn, yaw]);

  return drawn;
}

type Cuboid = [u: number, v: number, w: number, h: number, d: number];

function Part({
  cuboid,
  at,
  texture,
  inflate = 0,
  mirror = false,
}: {
  cuboid: Cuboid;
  at: [number, number, number];
  texture: Texture;
  inflate?: number;
  mirror?: boolean;
}) {
  const [u, v, w, h, d] = cuboid;
  const [width, height, depth] = [w, h, d].map(
    (size) => (size + 2 * inflate) * SCALE,
  );
  const rows = texture.legacy ? 32 : 64;
  const faces: [
    x: number,
    y: number,
    tw: number,
    th: number,
    sw: number,
    sh: number,
    transform: string,
  ][] = [
    [u + d, v + d, w, h, width, height, `translateZ(${depth / 2}px)`],
    [
      u + 2 * d + w,
      v + d,
      w,
      h,
      width,
      height,
      `rotateY(180deg) translateZ(${depth / 2}px)`,
    ],
    [
      u,
      v + d,
      d,
      h,
      depth,
      height,
      `rotateY(-90deg) translateZ(${width / 2}px)`,
    ],
    [
      u + d + w,
      v + d,
      d,
      h,
      depth,
      height,
      `rotateY(90deg) translateZ(${width / 2}px)`,
    ],
    [
      u + d,
      v,
      w,
      d,
      width,
      depth,
      `rotateX(90deg) translateZ(${height / 2}px)`,
    ],
    [
      u + d + w,
      v,
      w,
      d,
      width,
      depth,
      `rotateX(-90deg) translateZ(${height / 2}px)`,
    ],
  ];

  return (
    <div
      className="absolute transform-3d"
      style={{
        transform: `translate3d(${at[0] * SCALE}px, ${at[1] * SCALE}px, ${at[2] * SCALE}px)${mirror ? " scaleX(-1)" : ""}`,
      }}
    >
      {faces.map(([x, y, tw, th, sw, sh, transform]) => {
        const [sx, sy] = [sw / tw, sh / th];

        return (
          <div
            key={transform}
            className="absolute"
            style={{
              left: -sw / 2,
              top: -sh / 2,
              width: sw,
              height: sh,
              transform,
              backgroundImage: `url(${texture.src})`,
              backgroundSize: `${64 * sx}px ${rows * sy}px`,
              backgroundPosition: `${-x * sx}px ${-y * sy}px`,
              imageRendering: "pixelated",
            }}
          />
        );
      })}
    </div>
  );
}

function Model({ texture }: { texture: Texture }) {
  const arm = texture.slim ? 3 : 4;
  const side = 4 + arm / 2;
  const { legacy } = texture;

  return (
    <>
      <Part cuboid={[0, 0, 8, 8, 8]} at={[0, -12, 0]} texture={texture} />
      <Part cuboid={[16, 16, 8, 12, 4]} at={[0, -2, 0]} texture={texture} />
      <Part
        cuboid={[40, 16, arm, 12, 4]}
        at={[-side, -2, 0]}
        texture={texture}
      />
      <Part
        cuboid={legacy ? [40, 16, arm, 12, 4] : [32, 48, arm, 12, 4]}
        at={[side, -2, 0]}
        texture={texture}
        mirror={legacy}
      />
      <Part cuboid={[0, 16, 4, 12, 4]} at={[-2, 10, 0]} texture={texture} />
      <Part
        cuboid={legacy ? [0, 16, 4, 12, 4] : [16, 48, 4, 12, 4]}
        at={[2, 10, 0]}
        texture={texture}
        mirror={legacy}
      />
      <Part
        cuboid={[32, 0, 8, 8, 8]}
        at={[0, -12, 0]}
        texture={texture}
        inflate={0.5}
      />
      {!legacy && (
        <>
          <Part
            cuboid={[16, 32, 8, 12, 4]}
            at={[0, -2, 0]}
            texture={texture}
            inflate={0.25}
          />
          <Part
            cuboid={[40, 32, arm, 12, 4]}
            at={[-side, -2, 0]}
            texture={texture}
            inflate={0.25}
          />
          <Part
            cuboid={[48, 48, arm, 12, 4]}
            at={[side, -2, 0]}
            texture={texture}
            inflate={0.25}
          />
          <Part
            cuboid={[0, 32, 4, 12, 4]}
            at={[-2, 10, 0]}
            texture={texture}
            inflate={0.25}
          />
          <Part
            cuboid={[0, 48, 4, 12, 4]}
            at={[2, 10, 0]}
            texture={texture}
            inflate={0.25}
          />
        </>
      )}
    </>
  );
}

export function SkinPanel({
  id,
  uuid,
  name,
}: {
  id: string;
  uuid: string;
  name: string;
}) {
  const { t } = useTranslation();
  const canvasId = useId();
  const src = `/api/skin/texture?uuid=${uuid}`;
  const [texture, setTexture] = useState<Texture | "error">();
  const [yaw, setYaw] = useState(-30);
  const dragX = useRef<number | null>(null);
  const drawn = useRenderer(
    canvasId,
    texture === "error" ? undefined : texture,
    yaw,
  );
  useRevealOnOpen(id);

  // Fetched rather than loaded as an image, for `X-Skin-Model`: the game takes
  // the arm width from the account, not the
  // texture.
  useEffect(() => {
    const controller = new AbortController();
    let url = "";

    const load = async () => {
      const response = await fetch(src, { signal: controller.signal });
      if (!response.ok)
        throw new Error(`The skin texture answered ${response.status}`);
      const blob = await response.blob();
      url = URL.createObjectURL(blob);
      const image = new Image();
      image.src = url;
      await image.decode();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (controller.signal.aborted) return;
      setTexture({
        src: url,
        bytes,
        slim: response.headers.get("X-Skin-Model") === "slim",
        legacy: image.naturalHeight === 32,
      });
    };

    load().catch(() => {
      if (!controller.signal.aborted) setTexture("error");
    });

    return () => {
      controller.abort();
      URL.revokeObjectURL(url);
    };
  }, [src]);

  const turn = (by: number) => setYaw((yaw) => yaw + by);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragX.current === null) return;
    turn((event.clientX - dragX.current) * DRAG);
    dragX.current = event.clientX;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = ARROW_TURNS[event.key];
    if (!step) return;
    event.preventDefault();
    turn(step);
  };
  const degrees = ((Math.round(yaw) % 360) + 360) % 360;

  return (
    <Box
      id={id}
      title={<h2 className="mc-crisp text-mc-1.5">{t("player.skin.title")}</h2>}
      className="content:flex content:flex-col content:gap-4"
    >
      {texture === "error" ? (
        <p className="mc-crisp self-center text-mc-1 text-mc-red">
          {t("player.skin.error")}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-6 self-center sm:flex-row sm:items-end">
          <div
            role="slider"
            aria-label={t("player.skin.label", { name })}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={degrees}
            aria-valuetext={t("player.skin.angle", { degrees })}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              dragX.current = event.clientX;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={onPointerMove}
            onPointerUp={() => (dragX.current = null)}
            onPointerCancel={() => (dragX.current = null)}
            className="relative h-80 w-64 cursor-grab touch-pan-y select-none perspective-[1000px] active:cursor-grabbing"
          >
            {texture && !drawn && (
              <div
                className="absolute top-1/2 left-1/2 transform-3d"
                style={{ transform: `rotateX(-10deg) rotateY(${yaw}deg)` }}
              >
                <Model texture={texture} />
              </div>
            )}
            {/* The stage takes the pointer, so a drag turns either model. */}
            {texture && (
              <canvas
                id={canvasId}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                aria-hidden
                className={cn(
                  "pointer-events-none absolute inset-0",
                  !drawn && "invisible",
                )}
              />
            )}
          </div>
          {/* Its box is held from the start, so the panel opens at its full
              height and the download is in view. */}
          <img
            src={src}
            alt={t("player.skin.file", { name })}
            width={128}
            height={texture?.legacy ? 64 : 128}
            className={
              texture
                ? "[image-rendering:pixelated]"
                : "invisible [image-rendering:pixelated]"
            }
          />
        </div>
      )}
      <Button asChild className="self-center sm:min-w-48">
        <a href={src} download={`${name}-skin.png`}>
          {t("player.skin.download")}
        </a>
      </Button>
    </Box>
  );
}
