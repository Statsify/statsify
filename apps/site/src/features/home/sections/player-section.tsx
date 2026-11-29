/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { ArcadePreview } from "../previews/arcade";
import { BaseSection } from "./base-section";
import { BedWarsPreview } from "../previews/bedwars";
import { Command } from "~/components/ui/command";
import { Divider } from "~/components/ui/divider";
import { DuelsPreview } from "../previews/duels";
import { SkyWarsPreview } from "../previews/skywars";
import { Tab, Tabs } from "~/components/ui/tabs";
import { cn } from "~/lib/util";
import { useState } from "react";
import type { HomePreviews } from "@statsify/contract";

type Players = HomePreviews["players"];

const games = [
  {
    tab: "bedwars",
    formatted: "BedWars",
    icon: "/icons/bed.png",
  },
  {
    tab: "skywars",
    formatted: "SkyWars",
    icon: "/icons/ender-eye.png",
  },
  {
    tab: "duels",
    formatted: "Duels",
    icon: "/icons/fishing-rod.png",
  },
  {
    tab: "arcade",
    formatted: "Arcade",
    icon: "/icons/slime-ball.png",
  },
] as const;

export function PlayerSection({ players }: { players: Players }) {
  const [gameIndex, setGameIndex] = useState<number>(0);

  const available = games.filter((game) => players[game.tab]);

  const selected = available[gameIndex];
  const current = selected ?? available[0];
  if (!current) return null;

  const { bedwars, skywars, duels, arcade } = players;

  return (
    <BaseSection
      background={current.tab}
      className="flex-col lg:flex-row justify-between items-center lg:py-0"
    >
      <div className="mx-4 lg:mx-0 flex flex-col gap-4 max-w-100 xl:max-w-120 text-mc-white text-center lg:text-start ">
        <h1 className="text-mc-4 lg:text-mc-7 font-bold text-mc-yellow">
          Players
        </h1>
        <p className="text-mc-1.75 lg:text-mc-2 leading-6">
          Statsify has a profile for every Hypixel game. Run{" "}
          <Command command="/bedwars" /> to see your BedWars stats. Use{" "}
          <Command command="/verify" /> to link your Minecraft account, so
          commands show your stats without typing your name.
        </p>
      </div>
      <div className="relative w-full lg:w-fit h-full flex flex-col justify-center items-center p-4 lg:p-8 before:absolute before:bg-gradient-to-b before:from-white/20 before:to-white/50 before:mix-blend-overlay before:w-full before:h-full before:-z-20 after:mix-blend-overlay after:w-full after:h-full after:content-[''] after:absolute after:shadow-[0_0_10px_white,0_0_30px_10px_white] after:shadow-white after:-z-20">
        <div className="w-fit flex flex-col gap-4">
          <Tabs
            tab={gameIndex}
            onTabChange={setGameIndex}
            className="grid grid-cols-2 xl:grid-cols-4 grid-flow-row gap-4 text-center xl:w-full"
          >
            {available.map(({ tab, formatted, icon }, index) => (
              <Tab key={tab} tab={index}>
                <img
                  src={icon}
                  width={32}
                  height={32}
                  alt=""
                  style={{ imageRendering: "pixelated" }}
                  className="w-6 h-6 lg:w-8 lg:h-8 opacity-80 group-aria-pressed:opacity-100 transition-opacity"
                />
                {formatted}
              </Tab>
            ))}
          </Tabs>
          <Divider variant="black" />
          <div className="grid grid-areas-stack">
            {bedwars && (
              <BedWarsPreview
                player={bedwars}
                className={cn(
                  "grid-area-stack invisible",
                  selected?.tab === "bedwars" && "visible",
                )}
              />
            )}
            {skywars && (
              <SkyWarsPreview
                player={skywars}
                className={cn(
                  "grid-area-stack invisible",
                  selected?.tab === "skywars" && "visible",
                )}
              />
            )}
            {duels && (
              <DuelsPreview
                player={duels}
                className={cn(
                  "grid-area-stack invisible",
                  selected?.tab === "duels" && "visible",
                )}
              />
            )}
            {arcade && (
              <ArcadePreview
                player={arcade}
                className={cn(
                  "grid-area-stack invisible",
                  selected?.tab === "arcade" && "visible",
                )}
              />
            )}
          </div>
        </div>
      </div>
    </BaseSection>
  );
}
