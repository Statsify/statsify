use std::collections::HashMap;

use image::{Rgba, RgbaImage};
use serde_json::{Map, Value};
use statsify_minecraft_font::Resources;

use crate::canvas::{channel, paint, Rect};
use crate::legacy::legacy_name;
use crate::pack::{parse_json, without_namespace};
use crate::text::{color_name, runs, DrawOptions, Font, WHITE};
use crate::{Error, ItemStack, PackStack, Result};

pub(crate) type Names = HashMap<String, String>;

const NAMES: &str = "assets/minecraft/lang/en_us.json";

const HIDE_UNBREAKABLE: u32 = 4;

const COMMON: &str = "§f";
const RARE: &str = "§b";

const BACKGROUND: Rgba<u8> = Rgba([16, 0, 16, 240]);
const BORDER_TOP: Rgba<u8> = Rgba([80, 0, 255, 80]);
const BORDER_BOTTOM: Rgba<u8> = Rgba([40, 0, 127, 80]);

pub(crate) const PADDING: f64 = 4.0;
const TEXT_HEIGHT: f64 = 8.0;
const LINE_HEIGHT: f64 = 10.0;
const TITLE_GAP: f64 = 2.0;

/// English names by translation key, merged across packs.
pub(crate) fn load_names(stack: &PackStack) -> Result<Names> {
  let files = stack.read_all(NAMES)?;

  if files.is_empty() {
    return Err(Error::MissingFile(NAMES.to_string()));
  }

  let mut names = Names::new();

  // Highest priority first, so its names have to go in last
  for file in files.iter().rev() {
    names.extend(parse_json::<Names>(file, NAMES)?);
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

/// The color code of an item's rarity, which 1.8 puts before its name.
fn rarity(item: &ItemStack) -> &'static str {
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

/// Renamed items start italic until a color code in the name clears it.
pub(crate) fn tooltip_lines(item: &ItemStack, names: &Names) -> Result<Vec<Value>> {
  let rarity = rarity(item);
  let name = match &item.name {
    Some(name) => prefixed(
      name,
      &format!("{rarity}§o"),
      &[
        ("color", color_name(rarity).into()),
        ("italic", true.into()),
      ],
    ),
    None => Value::String(format!("{rarity}{}", plain_name(item, names)?)),
  };

  let mut lines = vec![name];

  // 1.8 draws every line under the name gray unless it sets its own color
  if let Some(tooltip) = &item.tooltip {
    let gray = [("color", "gray".into())];
    lines.extend(tooltip.iter().map(|line| prefixed(line, "§7", &gray)));
    return Ok(lines);
  }

  let lore_style = [("color", "dark_purple".into()), ("italic", true.into())];

  for line in item.lore.iter().flatten() {
    lines.push(prefixed(line, "§5§o", &lore_style));
  }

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

pub(crate) fn draw_tooltip(font: &Font, lines: &[Value], scale: u32, tick: u32) -> RgbaImage {
  let lines: Vec<_> = lines.iter().map(|line| runs(line, WHITE)).collect();
  let widths = lines.iter().map(|line| font.width(line));
  let width = widths.fold(0.0, f64::max);
  let height = match lines.len() {
    0 | 1 => TEXT_HEIGHT,
    count => TEXT_HEIGHT + TITLE_GAP + (count - 1) as f64 * LINE_HEIGHT,
  };

  let pixels = |size: f64| ((size + 2.0 * PADDING) * f64::from(scale)) as u32;
  let mut canvas = RgbaImage::new(pixels(width), pixels(height));
  draw_frame(&mut canvas, width, height, f64::from(scale));

  let options = DrawOptions {
    scale,
    shadow: true,
    tick,
  };

  for (index, line) in lines.iter().enumerate() {
    let gap = if index > 0 { TITLE_GAP } else { 0.0 };
    let top = PADDING + index as f64 * LINE_HEIGHT + gap;
    font.draw(&mut canvas, line, (PADDING, top), &options);
  }

  canvas
}

/// Draws a tooltip's background and border around text of a size.
fn draw_frame(canvas: &mut RgbaImage, text_width: f64, text_height: f64, scale: f64) {
  let (x, y) = (PADDING, PADDING);
  let (right, bottom) = (x + text_width, y + text_height);

  #[rustfmt::skip]
  let frame = [
    ([x - 3.0, y - 4.0, right + 3.0, y - 3.0], BACKGROUND, BACKGROUND),
    ([x - 3.0, bottom + 3.0, right + 3.0, bottom + 4.0], BACKGROUND, BACKGROUND),
    ([x - 3.0, y - 3.0, right + 3.0, bottom + 3.0], BACKGROUND, BACKGROUND),
    ([x - 4.0, y - 3.0, x - 3.0, bottom + 3.0], BACKGROUND, BACKGROUND),
    ([right + 3.0, y - 3.0, right + 4.0, bottom + 3.0], BACKGROUND, BACKGROUND),
    ([x - 3.0, y - 2.0, x - 2.0, bottom + 2.0], BORDER_TOP, BORDER_BOTTOM),
    ([right + 2.0, y - 2.0, right + 3.0, bottom + 2.0], BORDER_TOP, BORDER_BOTTOM),
    ([x - 3.0, y - 3.0, right + 3.0, y - 2.0], BORDER_TOP, BORDER_TOP),
    ([x - 3.0, bottom + 2.0, right + 3.0, bottom + 3.0], BORDER_BOTTOM, BORDER_BOTTOM),
  ];

  for ([left, top, right, bottom], from, to) in frame {
    let rect = Rect::new(left, top, right - left, bottom - top).scaled(scale);

    paint(canvas, rect, |_, row| {
      blend(from, to, (f64::from(row) + 0.5 - rect.y) / rect.height)
    });
  }
}
