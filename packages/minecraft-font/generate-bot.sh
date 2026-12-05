#!/bin/sh
set -eu

build() {
  cargo run --release -- legacy \
    --pack ../../assets/public/minecraft-textures/default \
    --pack ../../assets/private/minecraft-textures/default \
    --pack "../../assets/private/minecraft-textures/$1" \
    --positions ../rendering/positions.json \
    --subsets all \
    --family "$2" \
    --out "../rendering/fonts/$1"
}

build default Minecraft
build hd "Minecraft HD"
build fpack "Minecraft FPack"
