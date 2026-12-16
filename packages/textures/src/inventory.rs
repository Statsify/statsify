use image::{Rgba, RgbaImage};
use once_cell::sync::OnceCell;
use serde_json::Value;

use crate::canvas::{channel, decode_png, draw_image, fill_rect, rgb, Rect};
use crate::legacy::max_damage;
use crate::pack::asset_path;
use crate::text::{runs, DrawOptions, Font, WHITE};
use crate::tooltip::{draw_tooltip, load_names, tooltip_lines, Names};
use crate::{Error, ItemRenderer, ItemStack, PackStack, Result, Skins};

const SLOT: u32 = 18;
const EDGE: u32 = 7;
const TITLE_HEIGHT: u32 = 17;

pub(crate) const TITLE_ORIGIN: (u32, u32) = (8, 6);

pub(crate) const CHEST_SCREEN: &str = "minecraft:gui/container/generic_54";
const CHEST_SCREEN_SIZE: f64 = 256.0;
const CHEST_SCREEN_BOTTOM: u32 = 215;
const CHEST_ROWS: u32 = 6;
const CHEST_COLS: u32 = 9;

const TITLE_COLOR: u32 = 0x40_40_40;

const COUNT_TOP: u32 = 10;
const BAR_ORIGIN: (f64, f64) = (3.0, 14.0);
const BAR_WIDTH: f64 = 13.0;

/// Geometry is in GUI pixels, and `scale` canvas pixels make one GUI pixel.
#[derive(Clone, Debug)]
pub struct InventorySize {
  pub rows: u32,
  pub cols: u32,
  pub scale: u32,
  pub title: Option<String>,
}

impl InventorySize {
  fn title(&self) -> Option<&str> {
    self.title.as_deref().filter(|title| !title.is_empty())
  }

  fn slots_top(&self) -> u32 {
    match self.title() {
      Some(_) => TITLE_HEIGHT,
      None => EDGE,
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

struct Gui {
  font: Font,
  chest_screen: Option<RgbaImage>,
}

impl Gui {
  fn load(stack: &PackStack) -> Result<Self> {
    let path = asset_path(CHEST_SCREEN, "textures", ".png");

    let chest_screen = match stack.get(&path) {
      Some(file) => Some(decode_png(file).map_err(|_| Error::InvalidPng(path))?),
      None => None,
    };

    Ok(Self {
      font: Font::load(stack)?,
      chest_screen,
    })
  }
}

/// Draws inventories and tooltips over an [`ItemRenderer`], loading the font, names and chest
/// screen on first use.
pub struct InventoryRenderer {
  items: ItemRenderer,
  names: OnceCell<Names>,
  gui: OnceCell<Gui>,
}

impl InventoryRenderer {
  pub fn new(items: ItemRenderer) -> Self {
    Self {
      items,
      names: OnceCell::new(),
      gui: OnceCell::new(),
    }
  }

  pub fn items(&self) -> &ItemRenderer {
    &self.items
  }

  fn names(&self) -> Result<&Names> {
    self
      .names
      .get_or_try_init(|| load_names(self.items.stack()))
  }

  fn gui(&self) -> Result<&Gui> {
    self.gui.get_or_try_init(|| Gui::load(self.items.stack()))
  }

  pub fn tooltip_lines(&self, item: &ItemStack) -> Result<Vec<Value>> {
    tooltip_lines(item, self.names()?)
  }

  pub fn render_tooltip(&self, item: &ItemStack, scale: u32, tick: u32) -> Result<RgbaImage> {
    let lines = self.tooltip_lines(item)?;
    Ok(draw_tooltip(&self.gui()?.font, &lines, scale, tick))
  }

  /// Draws slots row by row, leaving out those past the last row.
  pub fn render(
    &self,
    slots: &[Option<ItemStack>],
    size: &InventorySize,
    tick: u32,
    skins: &Skins,
  ) -> Result<RgbaImage> {
    let gui = self.gui()?;
    let mut canvas = background(Some(&gui.font), gui.chest_screen.as_ref(), size);
    self.draw_slots(&mut canvas, slots, size, tick, skins)?;
    Ok(canvas)
  }

  /// Draws slots over an inventory `render` drew, so a page can redraw only those that animate.
  pub fn draw_slots(
    &self,
    canvas: &mut RgbaImage,
    slots: &[Option<ItemStack>],
    size: &InventorySize,
    tick: u32,
    skins: &Skins,
  ) -> Result<()> {
    let icon = |item: &ItemStack| self.items.render(item, size.scale, tick, skins).map(Some);
    draw_slots(canvas, Some(&self.gui()?.font), slots, size, icon)
  }
}

/// Draws slots row by row, leaving out those past the last row or without an icon, and counts
/// only with a font.
pub(crate) fn draw_slots(
  canvas: &mut RgbaImage,
  font: Option<&Font>,
  slots: &[Option<ItemStack>],
  size: &InventorySize,
  icon: impl Fn(&ItemStack) -> Result<Option<RgbaImage>>,
) -> Result<()> {
  let shown = (size.rows * size.cols) as usize;

  for (slot, item) in (0..).zip(slots.iter().take(shown)) {
    if let Some(item) = item {
      if let Some(icon) = icon(item)? {
        draw_slot(canvas, font, size, slot, item, &icon);
      }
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
  let rect = Rect::new(f64::from(x), f64::from(y), width, height);
  fill_rect(canvas, rect.scaled(f64::from(scale)), color);
}

fn draw_slot(
  canvas: &mut RgbaImage,
  font: Option<&Font>,
  size: &InventorySize,
  slot: u32,
  item: &ItemStack,
  icon: &RgbaImage,
) {
  let (x, y) = size.slot_origin(slot);
  let left = f64::from((x + 1) * size.scale);
  let top = f64::from((y + 1) * size.scale);

  let source = Rect::new(0.0, 0.0, icon.width(), icon.height());
  let target = Rect::new(left, top, icon.width(), icon.height());
  draw_image(canvas, source, target, |x, y| *icon.get_pixel(x, y));

  let count = item.count.filter(|&count| count > 1);

  if let (Some(count), Some(font)) = (count, font) {
    draw_count(canvas, font, size, slot, count);
  }

  if item.unbreakable != Some(true) {
    draw_durability(canvas, size, slot, item);
  }
}

fn draw_count(canvas: &mut RgbaImage, font: &Font, size: &InventorySize, slot: u32, count: u32) {
  let count = runs(&Value::from(count.to_string()), WHITE);
  let (right, top) = size.count_origin(slot);
  let left = f64::from(right) - font.width(&count);

  let options = DrawOptions {
    scale: size.scale,
    shadow: true,
    tick: 0,
  };

  font.draw(canvas, &count, (left, f64::from(top)), &options);
}

/// The bar under a damaged item, which shortens and turns from green to red as it wears.
fn draw_durability(canvas: &mut RgbaImage, size: &InventorySize, slot: u32, item: &ItemStack) {
  let damage = item.damage.filter(|&damage| damage > 0);

  let (Some(damage), Some(max)) = (damage, max_damage(&item.id)) else {
    return;
  };

  let remaining = |full: f64| (full - f64::from(damage) * full / f64::from(max)).round();
  let green = remaining(255.0);
  let red = 255.0 - green;

  let black = rgb(0x00_00_00);
  let worn = Rgba([channel((red / 4.0).floor()), 64, 0, u8::MAX]);
  let unworn = Rgba([channel(red), channel(green), 0, u8::MAX]);

  let (slot_x, slot_y) = size.slot_origin(slot);
  let x = f64::from(slot_x) + BAR_ORIGIN.0;
  let y = f64::from(slot_y) + BAR_ORIGIN.1;

  for (width, height, color) in [
    (BAR_WIDTH, 2.0, black),
    (BAR_WIDTH - 1.0, 1.0, worn),
    (remaining(BAR_WIDTH), 1.0, unworn),
  ] {
    let bar = Rect::new(x, y, width, height);
    fill_rect(canvas, bar.scaled(f64::from(size.scale)), color);
  }
}

/// Draws an inventory's frame and empty slots, and its title when there's a font.
pub(crate) fn background(
  font: Option<&Font>,
  chest_screen: Option<&RgbaImage>,
  size: &InventorySize,
) -> RgbaImage {
  let scale = size.scale;
  let (width, height) = size.dimensions();
  let mut canvas = RgbaImage::new(width * scale, height * scale);

  match chest_screen {
    Some(screen) if size.cols == CHEST_COLS && size.rows <= CHEST_ROWS => {
      draw_chest_screen(&mut canvas, screen, size);
    }
    _ => draw_plain_screen(&mut canvas, size),
  }

  if let (Some(title), Some(font)) = (size.title(), font) {
    let (x, y) = TITLE_ORIGIN;
    let title = runs(&Value::from(title), TITLE_COLOR);
    let options = DrawOptions {
      scale,
      shadow: false,
      tick: 0,
    };

    let origin = (f64::from(x), f64::from(y));
    font.draw(&mut canvas, &title, origin, &options);
  }

  canvas
}

/// Draws a pack's chest screen in three strips: its top edge, as many rows as the inventory has
/// and its bottom edge.
fn draw_chest_screen(canvas: &mut RgbaImage, screen: &RgbaImage, size: &InventorySize) {
  let (width, _) = size.dimensions();
  let texel = f64::from(screen.width()) / CHEST_SCREEN_SIZE;
  let slots_top = size.slots_top();
  let slots_height = SLOT * size.rows;

  for (from, to, height) in [
    (0, 0, slots_top),
    (TITLE_HEIGHT, slots_top, slots_height),
    (CHEST_SCREEN_BOTTOM, slots_top + slots_height, EDGE),
  ] {
    let source = Rect::new(0.0, f64::from(from), width, height).scaled(texel);
    let target = Rect::new(0.0, f64::from(to), width, height).scaled(f64::from(size.scale));

    draw_image(canvas, source, target, |x, y| {
      let pixel = screen.get_pixel_checked(x, y);
      pixel.copied().unwrap_or(Rgba([0; 4]))
    });
  }
}

/// Draws a chest screen's colors at a size the pack's image can't fill.
fn draw_plain_screen(canvas: &mut RgbaImage, size: &InventorySize) {
  let (width, height) = size.dimensions();

  for (rect, color) in [
    ((1, 0, width - 2, height), 0x00_00_00),
    ((0, 1, width, height - 2), 0x00_00_00),
    ((1, 1, width - 2, height - 2), 0x55_55_55),
    ((1, 1, width - 3, height - 3), 0xff_ff_ff),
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
  fn finds_slots_under_titled_and_untitled_inventories() {
    let titled = InventorySize {
      rows: 3,
      cols: 9,
      scale: 2,
      title: Some("Kit".to_string()),
    };
    let untitled = InventorySize {
      title: Some(String::new()),
      ..titled.clone()
    };

    assert_eq!(titled.dimensions(), (176, 78));
    assert_eq!(untitled.dimensions(), (176, 68));
    assert_eq!(titled.slot_origin(10), (25, 35));
    assert_eq!(titled.count_origin(10), (43, 45));

    assert_eq!(titled.slot_at(25.0, 35.0), Some(10));
    assert_eq!(titled.slot_at(168.9, 70.9), Some(26));
    assert_eq!(untitled.slot_at(7.0, 7.0), Some(0));
    assert_eq!(titled.slot_at(7.0, 16.9), None);
    assert_eq!(titled.slot_at(169.0, 20.0), None);
    assert_eq!(titled.slot_at(6.9, 20.0), None);
  }
}
