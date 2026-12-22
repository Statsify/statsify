# @statsify/hypixel-data

Data taken from Hypixel's menus, and the adapters that turn what Hypixel stores into 26.3 items.

## Data

`getLegacyItem(id, damage)` turns a 1.8 id and Damage value into a 26.3 item. Its table comes from
`pnpm generate <26.3 jar or pack zip>`, which maps minecraft-data's 1.8 ids to 26.3 names, checks
them against the 26.3 pack and lists the Bukkit materials and potion effects Hypixel stores.

Every other `data/*.json` and `src/bedwars-shop.ts` was dumped from the game's layout editors, kit menus and shop menus
between October 26 and November 14, 2026. An item's `tooltip` holds the lines under its name as the
game drew them.
