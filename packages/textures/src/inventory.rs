use image::imageops::{self, FilterType};
use image::{Rgba, RgbaImage};

use crate::canvas::{channel, draw_over, rgb};
use crate::data::durability;
use crate::{ItemStack, Result};

const SLOT: u32 = 18;
const EDGE: u32 = 7;
const TITLE_HEIGHT: u32 = 17;

const CHEST_SCREEN_SIZE: u32 = 256;
const CHEST_SCREEN_BOTTOM: u32 = 215;
const CHEST_ROWS: u32 = 6;
const CHEST_COLS: u32 = 9;

const COUNT_TOP: u32 = 10;
const BAR_ORIGIN: (u32, u32) = (3, 14);
const BAR_WIDTH: u32 = 13;

/// Geometry is in GUI pixels, and `scale` canvas pixels make one GUI pixel.
#[derive(Clone, Debug)]
pub struct InventorySize {
  pub rows: u32,
  pub cols: u32,
  pub scale: u32,
  pub titled: bool,
}

impl InventorySize {
  /// Where a title starts, x then y.
  pub const TITLE_ORIGIN: (u32, u32) = (8, 6);

  fn slots_top(&self) -> u32 {
    if self.titled {
      TITLE_HEIGHT
    } else {
      EDGE
    }
  }

  pub fn dimensions(&self) -> (u32, u32) {
    (
      EDGE * 2 + SLOT * self.cols,
      self.slots_top() + SLOT * self.rows + EDGE,
    )
  }

  pub fn slot_origin(&self, slot: u32) -> (u32, u32) {
    (
      EDGE + slot % self.cols * SLOT,
      self.slots_top() + slot / self.cols * SLOT,
    )
  }

  /// Where a slot's count ends on the right, and its top.
  pub fn count_origin(&self, slot: u32) -> (u32, u32) {
    let (x, y) = self.slot_origin(slot);
    (x + SLOT, y + COUNT_TOP)
  }

  pub fn slot_at(&self, x: f64, y: f64) -> Option<u32> {
    let col = ((x - f64::from(EDGE)) / f64::from(SLOT)).floor();
    let row = ((y - f64::from(self.slots_top())) / f64::from(SLOT)).floor();
    let inside =
      (0.0..f64::from(self.cols)).contains(&col) && (0.0..f64::from(self.rows)).contains(&row);
    inside.then(|| row as u32 * self.cols + col as u32)
  }
}

pub fn draw_slots(
  canvas: &mut RgbaImage,
  slots: &[Option<ItemStack>],
  size: &InventorySize,
  icon: impl Fn(&ItemStack) -> Result<RgbaImage>,
) -> Result<()> {
  let shown = (size.rows * size.cols) as usize;

  for (slot, item) in (0..).zip(slots.iter().take(shown)) {
    if let Some(item) = item {
      draw_slot(canvas, size, slot, item, &icon(item)?);
    }
  }

  Ok(())
}

fn fill(
  canvas: &mut RgbaImage,
  scale: u32,
  (x, y, width, height): (u32, u32, u32, u32),
  color: Rgba<u8>,
) {
  let rect = RgbaImage::from_pixel(width * scale, height * scale, color);
  imageops::replace(canvas, &rect, i64::from(x * scale), i64::from(y * scale));
}

fn draw_slot(
  canvas: &mut RgbaImage,
  size: &InventorySize,
  slot: u32,
  item: &ItemStack,
  icon: &RgbaImage,
) {
  let (x, y) = size.slot_origin(slot);
  let left = (x + 1) * size.scale;
  let top = (y + 1) * size.scale;

  let mut drawn = imageops::crop_imm(canvas, left, top, icon.width(), icon.height()).to_image();
  draw_over(&mut drawn, icon);
  imageops::replace(canvas, &drawn, i64::from(left), i64::from(top));

  if item.unbreakable != Some(true) {
    draw_durability(canvas, size, slot, item);
  }
}

fn draw_durability(canvas: &mut RgbaImage, size: &InventorySize, slot: u32, item: &ItemStack) {
  let damage = item.damage.filter(|&damage| damage > 0);

  let (Some(damage), Some(uses)) = (damage, durability(&item.id)) else {
    return;
  };

  let remaining = |full: f64| (full - f64::from(damage) * full / f64::from(uses)).round();
  let green = remaining(255.0);
  let red = 255.0 - green;

  let black = rgb(0x00_00_00);
  let worn = Rgba([channel((red / 4.0).floor()), 64, 0, u8::MAX]);
  let unworn = Rgba([channel(red), channel(green), 0, u8::MAX]);

  let (slot_x, slot_y) = size.slot_origin(slot);
  let (x, y) = (slot_x + BAR_ORIGIN.0, slot_y + BAR_ORIGIN.1);
  let unworn_width = remaining(f64::from(BAR_WIDTH)) as u32;

  for (width, height, color) in [
    (BAR_WIDTH, 2, black),
    (BAR_WIDTH - 1, 1, worn),
    (unworn_width, 1, unworn),
  ] {
    fill(canvas, size.scale, (x, y, width, height), color);
  }
}

pub fn background(chest_screen: &RgbaImage, size: &InventorySize) -> RgbaImage {
  let (width, height) = size.dimensions();
  let mut canvas = RgbaImage::new(width * size.scale, height * size.scale);

  if size.cols == CHEST_COLS && size.rows <= CHEST_ROWS {
    draw_chest_screen(&mut canvas, chest_screen, size);
  } else {
    draw_plain_screen(&mut canvas, size);
  }

  canvas
}

fn draw_chest_screen(canvas: &mut RgbaImage, screen: &RgbaImage, size: &InventorySize) {
  let (width, _) = size.dimensions();
  let scale = size.scale;
  let side = CHEST_SCREEN_SIZE * scale;
  let screen = imageops::resize(screen, side, side, FilterType::Nearest);

  let slots_top = size.slots_top();
  let slots_height = SLOT * size.rows;

  for (from, to, height) in [
    (0, 0, slots_top),
    (TITLE_HEIGHT, slots_top, slots_height),
    (CHEST_SCREEN_BOTTOM, slots_top + slots_height, EDGE),
  ] {
    let strip = imageops::crop_imm(&screen, 0, from * scale, width * scale, height * scale);
    imageops::replace(canvas, &*strip, 0, i64::from(to * scale));
  }
}

fn draw_plain_screen(canvas: &mut RgbaImage, size: &InventorySize) {
  let (width, height) = size.dimensions();

  for (rect, color) in [
    ((1, 0, width - 2, height), 0x00_00_00),
    ((0, 1, width, height - 2), 0x00_00_00),
    ((1, 1, width - 2, height - 2), 0x55_55_55),
    ((1, 1, width - 4, height - 4), 0xff_ff_ff),
    ((3, 3, width - 6, height - 6), 0xc6_c6_c6),
  ] {
    fill(canvas, size.scale, rect, rgb(color));
  }

  for slot in 0..size.rows * size.cols {
    let (x, y) = size.slot_origin(slot);

    for (rect, color) in [
      ((x, y, SLOT, SLOT), 0x37_37_37),
      ((x + 1, y + 1, SLOT - 1, SLOT - 1), 0xff_ff_ff),
      ((x + 1, y + 1, SLOT - 2, SLOT - 2), 0x8b_8b_8b),
    ] {
      fill(canvas, size.scale, rect, rgb(color));
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn lays_out_titled_and_untitled_inventories() {
    let titled = InventorySize {
      rows: 3,
      cols: 9,
      scale: 2,
      titled: true,
    };
    let untitled = InventorySize {
      titled: false,
      ..titled.clone()
    };

    assert_eq!(titled.dimensions(), (176, 78));
    assert_eq!(untitled.dimensions(), (176, 68));
    assert_eq!(titled.slot_origin(10), (25, 35));
  }
}
