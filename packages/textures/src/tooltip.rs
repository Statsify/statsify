//! Item tooltips: the lines 1.8 shows for an item, in the frame the game draws around them, and
//! the sprites 26.3 draws behind them.

use std::collections::HashMap;

use image::{Rgba, RgbaImage};
use serde_json::{Map, Value};

use crate::canvas::{channel, decode_png, draw_images, paint, Rect};
use crate::pack::{parse_json, without_namespace};
use crate::text::{runs, DrawOptions, Font, WHITE};
use crate::{asset_path, legacy_name, Error, ItemStack, PackStack, Result};

pub(crate) type Names = HashMap<String, String>;

const NAMES: &str = "assets/minecraft/lang/en_us.json";

const HIDE_UNBREAKABLE: u32 = 4;

const BACKGROUND: Rgba<u8> = Rgba([16, 0, 16, 240]);
const BORDER_TOP: Rgba<u8> = Rgba([80, 0, 255, 80]);
const BORDER_BOTTOM: Rgba<u8> = Rgba([40, 0, 127, 80]);

const PADDING: f64 = 4.0;
const TEXT_HEIGHT: f64 = 8.0;
const LINE_HEIGHT: f64 = 10.0;
const TITLE_GAP: f64 = 2.0;

// 26.3 draws a tooltip's sprites this far past its text on every side
const SPRITE_MARGIN: u32 = 12;
const DEFAULT_SPRITES: &str = "minecraft:tooltip/";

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

/// Draws the frame 1.8 puts around a tooltip's text, which sits in `text`, in GUI pixels.
fn draw_frame(canvas: &mut RgbaImage, text: Rect, scale: f64) {
  let (x, y) = (text.x, text.y);
  let (right, bottom) = (x + text.width, y + text.height);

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
    let rect = Rect::new(left, top, right - left, bottom - top).scaled(scale);

    paint(canvas, rect, |_, row| {
      blend(from, to, (f64::from(row) + 0.5 - rect.y) / rect.height)
    });
  }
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
  draw_frame(&mut canvas, Rect::new(x, y, width, height), scale_f);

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

/// A GUI sprite that scales by keeping its borders and stretching the rest.
struct NineSlice {
  image: RgbaImage,
  width: f64,
  height: f64,
  /// Left, top, right and bottom.
  border: [f64; 4],
}

fn sprite_path(sprite: &str) -> String {
  let (namespace, name) = sprite.split_once(':').unwrap_or(("minecraft", sprite));
  asset_path(
    &format!("{namespace}:gui/sprites/{name}"),
    "textures",
    ".png",
  )
}

impl NineSlice {
  fn load(stack: &PackStack, sprite: &str) -> Result<Self> {
    let path = sprite_path(sprite);
    let invalid = || Error::InvalidSprite(path.clone());

    let file = stack
      .get(&path)
      .ok_or_else(|| Error::MissingTexture(path.clone()))?;
    let meta = stack.json(&format!("{path}.mcmeta"))?;
    let scaling = meta
      .as_ref()
      .and_then(|meta| meta.pointer("/gui/scaling"))
      .filter(|scaling| scaling.get("type").and_then(Value::as_str) == Some("nine_slice"))
      .ok_or_else(invalid)?;

    let number = |value: Option<&Value>| value.and_then(Value::as_f64).ok_or_else(invalid);
    let border = match scaling.get("border") {
      Some(Value::Object(sides)) => {
        let side = |name: &str| number(sides.get(name));
        [side("left")?, side("top")?, side("right")?, side("bottom")?]
      }
      border => [number(border)?; 4],
    };

    Ok(Self {
      image: decode_png(file)?,
      width: number(scaling.get("width"))?,
      height: number(scaling.get("height"))?,
      border,
    })
  }

  /// Covers the canvas, stretching the middle where the game would tile it.
  fn draw(&self, canvas: &mut RgbaImage) {
    let (width, height) = (f64::from(canvas.width()), f64::from(canvas.height()));
    let [left, top, right, bottom] = self.border;
    let scale_x = f64::from(self.image.width()) / self.width;
    let scale_y = f64::from(self.image.height()) / self.height;

    // Where each column and row starts and ends in the sprite, then on the canvas
    let columns = [
      (0.0, left, 0.0, left),
      (left, self.width - right, left, width - right),
      (self.width - right, self.width, width - right, width),
    ];
    let rows = [
      (0.0, top, 0.0, top),
      (top, self.height - bottom, top, height - bottom),
      (self.height - bottom, self.height, height - bottom, height),
    ];

    let parts: Vec<_> = columns
      .iter()
      .flat_map(|&(x1, x2, to_x1, to_x2)| {
        rows.iter().map(move |&(y1, y2, to_y1, to_y2)| {
          (
            Rect::new(
              x1 * scale_x,
              y1 * scale_y,
              (x2 - x1) * scale_x,
              (y2 - y1) * scale_y,
            ),
            Rect::new(to_x1, to_y1, to_x2 - to_x1, to_y2 - to_y1),
          )
        })
      })
      .collect();

    draw_images(canvas, &parts, |x, y| *self.image.get_pixel(x, y));
  }
}

/// Draws the background and frame sprites 26.3 puts behind a tooltip, filling a `width` ×
/// `height` canvas: a tooltip style's, or the default ones when the packs lack its frame.
pub(crate) fn draw_background(
  stack: &PackStack,
  style: Option<&str>,
  width: u32,
  height: u32,
) -> Result<RgbaImage> {
  let styled = style.map(|style| {
    let (namespace, name) = style.split_once(':').unwrap_or(("minecraft", style));
    format!("{namespace}:tooltip/{name}_")
  });
  let prefix = styled
    .filter(|prefix| stack.get(&sprite_path(&format!("{prefix}frame"))).is_some())
    .unwrap_or_else(|| DEFAULT_SPRITES.to_string());

  let mut canvas = RgbaImage::new(width, height);

  for part in ["background", "frame"] {
    let sprite = NineSlice::load(stack, &format!("{prefix}{part}"))?;
    let [left, top, right, bottom] = sprite.border;

    if left + right > f64::from(width) || top + bottom > f64::from(height) {
      return Err(Error::SpriteTooLarge {
        path: sprite_path(&format!("{prefix}{part}")),
        width,
        height,
      });
    }

    sprite.draw(&mut canvas);
  }

  Ok(canvas)
}

/// Draws 1.8's frame around the text that a `width` × `height` tooltip background surrounds.
pub fn legacy_tooltip_background(width: u32, height: u32) -> RgbaImage {
  let mut canvas = RgbaImage::new(width, height);
  let margin = f64::from(SPRITE_MARGIN);
  let text = Rect::new(
    margin,
    margin,
    f64::from(width) - 2.0 * margin,
    f64::from(height) - 2.0 * margin,
  );

  draw_frame(&mut canvas, text, 1.0);
  canvas
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn stretches_a_nine_slice_between_its_borders() {
    let image = RgbaImage::from_fn(3, 3, |x, y| Rgba([x as u8, y as u8, 0, 255]));
    let sprite = NineSlice {
      image,
      width: 3.0,
      height: 3.0,
      border: [1.0; 4],
    };

    let mut canvas = RgbaImage::new(5, 4);
    sprite.draw(&mut canvas);

    let columns: Vec<_> = (0..5).map(|x| canvas.get_pixel(x, 0)[0]).collect();
    let rows: Vec<_> = (0..4).map(|y| canvas.get_pixel(0, y)[1]).collect();
    assert_eq!(columns, [0, 1, 1, 1, 2]);
    assert_eq!(rows, [0, 1, 1, 2]);
  }
}
