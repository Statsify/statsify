//! Item tooltips: the lines 1.8 shows for an item, in the frame the game draws around them.

use std::collections::HashMap;

use image::{Rgba, RgbaImage};
use serde_json::{Map, Value};

use crate::canvas::{channel, paint, Rect};
use crate::pack::{parse_json, without_namespace};
use crate::text::{runs, DrawOptions, Font, WHITE};
use crate::{legacy_name, Error, ItemStack, PackStack, Result};

pub(crate) type Names = HashMap<String, String>;

const NAMES: &str = "assets/minecraft/lang/en_us.json";

const HIDE_UNBREAKABLE: u32 = 4;

const BACKGROUND: Rgba<u8> = Rgba([16, 0, 16, 240]);
const BORDER_TOP: Rgba<u8> = Rgba([80, 0, 255, 80]);
const BORDER_BOTTOM: Rgba<u8> = Rgba([40, 0, 127, 80]);

pub(crate) const PADDING: f64 = 4.0;
const TEXT_HEIGHT: f64 = 8.0;
const LINE_HEIGHT: f64 = 10.0;
const TITLE_GAP: f64 = 2.0;

/// English names by translation key, merged across packs.
pub(crate) fn load_names(stack: &PackStack) -> Result<Names> {
  let files: Vec<_> = stack
    .packs()
    .iter()
    .filter_map(|pack| pack.get(NAMES))
    .collect();

  if files.is_empty() {
    return Err(Error::MissingFile(NAMES.to_string()));
  }

  let mut names = Names::new();

  for file in files {
    let file: Names =
      serde_json::from_value(parse_json(file, NAMES)?).map_err(|error| Error::InvalidJson {
        path: NAMES.to_string(),
        reason: error.to_string(),
      })?;

    names.extend(file);
  }

  Ok(names)
}

/// The translation keys an item's English name may be under, the item's first.
pub(crate) fn name_keys(id: &str) -> [String; 2] {
  let path = without_namespace(id);
  [
    format!("item.minecraft.{path}"),
    format!("block.minecraft.{path}"),
  ]
}

fn prefixed(text: &Value, codes: &str, style: &[(&str, Value)]) -> Value {
  if let Value::String(text) = text {
    return Value::String(format!("{codes}{text}"));
  }

  let mut component = Map::new();
  component.insert("text".to_string(), Value::from(""));

  for (key, value) in style {
    component.insert((*key).to_string(), value.clone());
  }

  component.insert("extra".to_string(), Value::Array(vec![text.clone()]));
  Value::Object(component)
}

// 1.8 names come first because those are the names Hypixel players see
fn plain_name(item: &ItemStack, names: &Names) -> Result<String> {
  let enchanted = item.enchanted == Some(true);

  if let Some(legacy) = legacy_name(&item.id) {
    // 1.8 makes only common items aqua when enchanted
    return Ok(match legacy.strip_prefix("§f") {
      Some(name) if enchanted => format!("§b{name}"),
      _ => legacy.to_string(),
    });
  }

  let name = name_keys(&item.id)
    .iter()
    .find_map(|key| names.get(key))
    .ok_or_else(|| Error::MissingName(item.id.clone()))?;

  Ok(if enchanted {
    format!("§b{name}")
  } else {
    name.clone()
  })
}

/// The lines of an item's tooltip. Renamed items start italic until a color code clears it.
pub(crate) fn tooltip_lines(item: &ItemStack, names: &Names) -> Result<Vec<Value>> {
  let name = match &item.name {
    Some(name) => prefixed(name, "§o", &[("italic", true.into())]),
    None => Value::String(plain_name(item, names)?),
  };

  // 1.8 draws every line under the name gray unless it sets its own color
  if let Some(tooltip) = &item.tooltip {
    let gray = [("color", "gray".into())];
    let lines = tooltip.iter().map(|line| prefixed(line, "§7", &gray));
    return Ok(std::iter::once(name).chain(lines).collect());
  }

  let lore_style = [("color", "dark_purple".into()), ("italic", true.into())];
  let lore = item.lore.iter().flatten();

  let mut lines: Vec<_> = std::iter::once(name)
    .chain(lore.map(|line| prefixed(line, "§5§o", &lore_style)))
    .collect();

  let hidden = item.hide_flags.unwrap_or(0) & HIDE_UNBREAKABLE != 0;

  if item.unbreakable == Some(true) && !hidden {
    lines.push(Value::from("§9Unbreakable"));
  }

  Ok(lines)
}

fn blend(top: Rgba<u8>, bottom: Rgba<u8>, amount: f64) -> Rgba<u8> {
  let amount = amount.clamp(0.0, 1.0);
  Rgba(std::array::from_fn(|i| {
    let (top, bottom) = (f64::from(top[i]), f64::from(bottom[i]));
    channel(top + (bottom - top) * amount)
  }))
}

/// Draws tooltip lines in the vanilla frame, with 10 pixels between lines and 2 more under the
/// name.
pub(crate) fn draw_tooltip(font: &Font, lines: &[Value], scale: u32, tick: u32) -> RgbaImage {
  let lines: Vec<_> = lines.iter().map(|line| runs(line, WHITE)).collect();
  let width = lines
    .iter()
    .map(|line| font.width(line))
    .fold(0.0, f64::max);
  let height = match lines.len() {
    0 | 1 => TEXT_HEIGHT,
    count => TEXT_HEIGHT + TITLE_GAP + (count - 1) as f64 * LINE_HEIGHT,
  };

  let scale_f = f64::from(scale);
  let mut canvas = RgbaImage::new(
    ((width + 2.0 * PADDING) * scale_f) as u32,
    ((height + 2.0 * PADDING) * scale_f) as u32,
  );

  let (x, y) = (PADDING, PADDING);
  let (right, bottom) = (x + width, y + height);

  let frame = [
    (
      x - 3.0,
      y - 4.0,
      right + 3.0,
      y - 3.0,
      BACKGROUND,
      BACKGROUND,
    ),
    (
      x - 3.0,
      bottom + 3.0,
      right + 3.0,
      bottom + 4.0,
      BACKGROUND,
      BACKGROUND,
    ),
    (
      x - 3.0,
      y - 3.0,
      right + 3.0,
      bottom + 3.0,
      BACKGROUND,
      BACKGROUND,
    ),
    (
      x - 4.0,
      y - 3.0,
      x - 3.0,
      bottom + 3.0,
      BACKGROUND,
      BACKGROUND,
    ),
    (
      right + 3.0,
      y - 3.0,
      right + 4.0,
      bottom + 3.0,
      BACKGROUND,
      BACKGROUND,
    ),
    (
      x - 3.0,
      y - 2.0,
      x - 2.0,
      bottom + 2.0,
      BORDER_TOP,
      BORDER_BOTTOM,
    ),
    (
      right + 2.0,
      y - 2.0,
      right + 3.0,
      bottom + 2.0,
      BORDER_TOP,
      BORDER_BOTTOM,
    ),
    (
      x - 3.0,
      y - 3.0,
      right + 3.0,
      y - 2.0,
      BORDER_TOP,
      BORDER_TOP,
    ),
    (
      x - 3.0,
      bottom + 2.0,
      right + 3.0,
      bottom + 3.0,
      BORDER_BOTTOM,
      BORDER_BOTTOM,
    ),
  ];

  for (left, top, right, bottom, from, to) in frame {
    let rect = Rect::new(left, top, right - left, bottom - top).scaled(scale_f);

    paint(&mut canvas, rect, |_, row| {
      blend(from, to, (f64::from(row) + 0.5 - rect.y) / rect.height)
    });
  }

  let options = DrawOptions {
    scale,
    shadow: true,
    tick,
  };

  for (index, line) in lines.iter().enumerate() {
    let gap = if index > 0 { TITLE_GAP } else { 0.0 };
    let top = y + index as f64 * LINE_HEIGHT + gap;
    font.draw(&mut canvas, line, (x, top), &options);
  }

  canvas
}
