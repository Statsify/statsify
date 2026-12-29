use std::collections::HashMap;

use crate::data::legacy_name;
use crate::pack::without_namespace;
use crate::{Error, ItemStack, Result};

pub type Names = HashMap<String, String>;

const HIDE_UNBREAKABLE: u32 = 4;

const COMMON: &str = "§f";
const RARE: &str = "§b";

/// The translation keys an item's English name may be under, the item's first.
pub(crate) fn name_keys(id: &str) -> [String; 2] {
  let path = without_namespace(id);
  [
    format!("item.minecraft.{path}"),
    format!("block.minecraft.{path}"),
  ]
}

fn name_color(item: &ItemStack) -> &'static str {
  let base = legacy_name(&item.id).map_or(COMMON, |(code, _)| code);

  if base == COMMON && item.enchanted == Some(true) {
    RARE
  } else {
    base
  }
}

fn plain_name<'a>(item: &ItemStack, names: &'a Names) -> Result<&'a str> {
  if let Some((_, name)) = legacy_name(&item.id) {
    return Ok(name);
  }

  name_keys(&item.id)
    .iter()
    .find_map(|key| names.get(key))
    .map(String::as_str)
    .ok_or_else(|| Error::MissingName(item.id.clone()))
}

pub fn tooltip_lines(item: &ItemStack, names: &Names) -> Result<Vec<String>> {
  let color = name_color(item);
  let name = match &item.name {
    Some(name) => format!("{color}§o{name}"),
    None => format!("{color}{}", plain_name(item, names)?),
  };

  let mut lines = vec![name];

  if let Some(tooltip) = &item.tooltip {
    lines.extend(tooltip.iter().map(|line| format!("§7{line}")));
    return Ok(lines);
  }

  let lore = item.lore.iter().flatten();
  lines.extend(lore.map(|line| format!("§5§o{line}")));

  let hidden = item.hide_flags.unwrap_or(0) & HIDE_UNBREAKABLE != 0;

  if item.unbreakable == Some(true) && !hidden {
    lines.push("§9Unbreakable".to_string());
  }

  Ok(lines)
}
