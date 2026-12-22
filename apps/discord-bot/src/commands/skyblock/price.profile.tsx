/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU GPL v3 license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Container, Footer, If, Table } from "#components";
import { Empty } from "./components/Empty.js";
import { ItemSlot } from "./components/ItemSlot.js";
import { RARITY_COLORS, formatPriceAge } from "./skyblock-format.js";
import type { BaseProfileProps } from "#commands/base.hypixel-command";
import type { Canvas } from "skia-canvas";
import type { PriceView } from "@statsify/skyblock";

export const PRICE_ICON_SIZE = 64;

interface SkyBlockPriceProfileProps extends Pick<
  BaseProfileProps,
  "background" | "logo" | "user" | "t"
> {
  price: PriceView;
  icon?: Canvas;
}

export const SkyBlockPriceProfile = ({
  price,
  icon,
  background,
  logo,
  user,
  t,
}: SkyBlockPriceProfileProps) => {
  const { bazaar, lowestBin, npc } = price;
  const formatCoins = (coins: number) => t(coins >= 100 ? Math.floor(coins) : coins);
  const formatInstantPrice = (coins?: number) =>
    coins === undefined ? t("skyblock.none") : formatCoins(coins);

  return (
    <Container background={background}>
      <box width="100%" padding={{ left: 12, right: 12, top: 8, bottom: 8 }}>
        <ItemSlot icon={icon} size={PRICE_ICON_SIZE} />
        <div direction="column" margin={{ left: 12, right: 12 }}>
          <text align="left">{`§^3^${price.rarity ? RARITY_COLORS[price.rarity] : "§f"}${price.name}`}</text>
          <text align="left">{`§7${price.id}`}</text>
        </div>
      </box>
      <Table.table>
        <If condition={bazaar}>
          {({ instantBuy, instantSell, buyMovingWeek, sellMovingWeek }) => (
            <>
              <Table.tr>
                <Table.td
                  title={t("skyblock.bazaarBuy")}
                  value={formatInstantPrice(instantBuy)}
                  color="§a"
                />
                <Table.td
                  title={t("skyblock.bazaarSell")}
                  value={formatInstantPrice(instantSell)}
                  color="§6"
                />
              </Table.tr>
              <Table.tr>
                <Table.td title={t("skyblock.weeklyBuys")} value={t(buyMovingWeek)} color="§b" />
                <Table.td title={t("skyblock.weeklySells")} value={t(sellMovingWeek)} color="§b" />
              </Table.tr>
            </>
          )}
        </If>
        <If condition={lowestBin}>
          {({ coins, listings }) => (
            <Table.tr>
              <Table.td title={t("skyblock.lowestBin")} value={formatCoins(coins)} color="§6" />
              <Table.td title={t("skyblock.listings")} value={t(listings)} color="§e" />
            </Table.tr>
          )}
        </If>
        <If condition={npc !== undefined}>
          {() => (
            <Table.tr>
              <Table.td title={t("skyblock.npcSell")} value={formatCoins(npc!)} color="§e" />
            </Table.tr>
          )}
        </If>
      </Table.table>
      <Empty text={formatPriceAge(t, price.asOf)} />
      <Footer logo={logo} user={user} />
    </Container>
  );
};
