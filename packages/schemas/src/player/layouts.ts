/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import type { APIData } from "@statsify/util";
import { Field } from "#metadata";

type Slots = (string | undefined)[];

interface LayoutShape<T> {
  toSlots(layout: T): Slots;
  fromSlots(slots: string[]): T;
}

export const LIST_LAYOUT: LayoutShape<string> = {
  toSlots: (list) => list.split(",").map((slot) => (slot === "null" ? undefined : slot)),
  fromSlots: (slots) => slots.map((slot) => slot || "null").join(","),
};

export const SLOT_LAYOUT: LayoutShape<APIData> = {
  toSlots(layout) {
    const slots: Slots = [];

    for (const [slot, token] of Object.entries(layout)) slots[Number(slot)] = String(token);

    return slots;
  },
  fromSlots(slots) {
    const layout: Record<string, string> = {};

    for (const [slot, token] of slots.entries()) {
      if (token) layout[slot] = token;
    }

    return layout;
  },
};

export const LEGACY_LAYOUT: LayoutShape<APIData> = {
  toSlots: (layout) =>
    SLOT_LAYOUT.toSlots(layout).map((token) => token?.replace(/,0$/, "").replace(",", ":")),
  fromSlots(slots) {
    const legacy = slots.map(
      (token) => token && (token.includes(":") ? token.replace(":", ",") : `${token},0`)
    );
    return SLOT_LAYOUT.fromSlots(legacy);
  },
};

export const ITEM_LAYOUT: LayoutShape<APIData> = {
  toSlots(layout) {
    const slots: Slots = [];

    for (const [item, value] of Object.entries(layout)) {
      const token = item.replace(/^([^:]+):0$/, "$1").replaceAll(",", "/");

      for (const slot of [value].flat().map(Number)) {
        slots[slot] = slots[slot] ? `${slots[slot]}+${token}` : token;
      }
    }

    return slots;
  },
  fromSlots(slots) {
    const stacks = slots.map((slot) => {
      if (!slot) return [];
      const items = slot.replaceAll("/", ",").split("+");
      return items.map((item) => (item.includes(":") ? item : `${item}:0`));
    });

    const layout: Record<string, number[]> = {};

    // When items share a slot, the game shows the one whose key comes first
    const isNext = (item: string) =>
      stacks.every((stack) => stack[0] === item || !stack.includes(item));
    const findNext = () => stacks.find(([item]) => item && isNext(item))?.[0];

    for (let item = findNext(); item; item = findNext()) {
      layout[item] ??= [];

      for (const [slot, stack] of stacks.entries()) {
        if (stack[0] !== item) continue;
        layout[item].push(slot);
        stack.shift();
      }
    }

    return layout;
  },
};

const MIN_EMPTY_RUN = 4;

const createEmptySlots = (length: number) => Array.from({ length }, () => "");

function packSlots(slots: Slots) {
  const packed: string[] = [];
  let emptySlots = 0;

  for (const slot of slots) {
    if (!slot) {
      emptySlots++;
      continue;
    }

    if (emptySlots >= MIN_EMPTY_RUN) {
      packed.push(`*${emptySlots}`);
    } else {
      packed.push(...createEmptySlots(emptySlots));
    }

    packed.push(slot);
    emptySlots = 0;
  }

  return packed.join(",");
}

function unpackSlots(packed: string) {
  return packed
    .split(",")
    .flatMap((slot) => (slot.startsWith("*") ? createEmptySlots(Number(slot.slice(1))) : [slot]));
}

function encodeLayouts(layouts: [name: string, slots: Slots][]) {
  return layouts.map(([name, slots]) => `${name}=${packSlots(slots)}`).join(";");
}

function collectLayouts<T>(data: APIData, pattern: RegExp, shape: LayoutShape<T>) {
  const layouts: [string, Slots][] = [];

  for (const [key, layout] of Object.entries(data)) {
    const match = pattern.exec(key);
    if (match && typeof layout === "object" && layout !== null)
      layouts.push([match[1], shape.toSlots(layout)]);
  }

  return encodeLayouts(layouts);
}

export function decodeLayouts<T>(layouts: string, shape: LayoutShape<T>) {
  const decoded = new Map<string, T>();

  if (!layouts) return decoded;

  for (const layout of layouts.split(";")) {
    const [name, packed] = layout.split("=");
    decoded.set(name, shape.fromSlots(unpackSlots(packed)));
  }

  return decoded;
}

const encodeNbt = (nbt?: APIData) =>
  Array.isArray(nbt?.data) ? Buffer.from(nbt.data).toString("base64") : "";

export class PlayerLayouts {
  @Field()
  bedwars: string;

  @Field()
  duels: string;

  @Field()
  skywars: string;

  @Field()
  blitzsg: string;

  @Field()
  megawalls: string;

  @Field()
  pitInventory: string;

  @Field()
  pitArmor: string;

  constructor(stats: APIData) {
    const { favourites_2: quickBuy, favorite_slots: hotbar } = stats.Bedwars ?? {};
    const lists: [string, Slots][] = [];

    if (typeof quickBuy === "string") lists.push(["quickBuy", LIST_LAYOUT.toSlots(quickBuy)]);
    if (typeof hotbar === "string") lists.push(["hotbar", LIST_LAYOUT.toSlots(hotbar)]);
    this.bedwars = encodeLayouts(lists);

    this.duels = collectLayouts(stats.Duels ?? {}, /^layout_(.+)$/, SLOT_LAYOUT);
    this.skywars = collectLayouts(stats.SkyWars ?? {}, /^kit_(.+)_inventory$/, ITEM_LAYOUT);
    this.blitzsg = collectLayouts(stats.HungerGames ?? {}, /^(.+)Inventory$/, LEGACY_LAYOUT);
    this.megawalls = collectLayouts(stats.Walls3 ?? {}, /^(.+)Inventory$/, LEGACY_LAYOUT);

    this.pitInventory = encodeNbt(stats.Pit?.profile?.inv_contents);
    this.pitArmor = encodeNbt(stats.Pit?.profile?.inv_armor);
  }
}
