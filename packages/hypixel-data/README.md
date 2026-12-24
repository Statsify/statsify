# @statsify/hypixel-data

Turns the 1.8 items Hypixel stores into 26.3 items.

`getLegacyItem(id, damage)` turns a 1.8 id and Damage value into a 26.3 item. Its table comes from
`pnpm generate <26.3 jar or pack zip>`, which maps minecraft-data's 1.8 ids to 26.3 names, checks
them against the 26.3 pack and lists the Bukkit materials and potion effects Hypixel stores.
