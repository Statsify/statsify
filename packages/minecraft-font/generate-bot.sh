#!/bin/sh
set -eu

build() {
  cargo run --release -- \
    --pack ../../assets/public/minecraft-textures/default \
    --pack ../../assets/private/minecraft-textures/default \
    --pack "../../assets/private/minecraft-textures/$1" \
    --family "$2" \
    --subset "$3" \
    --out "../rendering/fonts/$1"
}

build default Minecraft all
build hd "Minecraft HD" ascii
build fpack "Minecraft FPack" ascii
