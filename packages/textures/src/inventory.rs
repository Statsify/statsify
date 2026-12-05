//! Inventories as the chest screen draws them: slots, item icons, counts, durability bars and the
//! title.

use std::sync::OnceLock;

use image::{Rgba, RgbaImage};
#[cfg(not(target_arch = "wasm32"))]
use napi_derive::napi;
use serde_json::Value;

use crate::canvas::{channel, decode_png, draw_image, fill_rect, rgb, Rect};
use crate::text::{runs, DrawOptions, Font, WHITE};
use crate::tooltip::{draw_tooltip, load_names, tooltip_lines, Names};
use crate::{asset_path, max_damage, ItemRenderer, ItemStack, PackStack, Result, Skins};

/// An inventory shape by the name `<mc-inventory>`'s `layout` attribute gives it.
pub struct InventoryLayout {
  pub name: &'static str,
  pub rows: u32,
  pub cols: u32,
}

pub const LAYOUTS: [InventoryLayout; 4] = [
  InventoryLayout {
    name: "chest",
    rows: 3,
    cols: 9,
  },
  InventoryLayout {
    name: "large-chest",
    rows: 6,
    cols: 9,
  },
  InventoryLayout {
    name: "shop",
    rows: 6,
    cols: 9,
  },
  InventoryLayout {
    name: "hotbar",
    rows: 1,
    cols: 9,
  },
];

// Container geometry in GUI pixels, from the vanilla chest screen
const SLOT: u32 = 18;
const EDGE: u32 = 7;
const TITLE_HEIGHT: u32 = 17;

pub const TITLE_ORIGIN: (u32, u32) = (8, 6);

pub(crate) const CHEST_SCREEN: &str = "minecraft:gui/container/generic_54";

// GUI pixels across the chest screen texture, which HD packs draw larger
const CHEST_SCREEN_SIZE: f64 = 256.0;

// The chest screen's bottom edge starts below its player inventory
const CHEST_SCREEN_BOTTOM: u32 = 215;

const TITLE_COLOR: u32 = 0x40_40_40;

// From a slot's top left corner
const COUNT_TOP: u32 = 10;
const BAR_ORIGIN: (f64, f64) = (3.0, 14.0);
const BAR_WIDTH: f64 = 13.0;

/// An inventory's slots and title, and how many pixels make a GUI pixel. Its geometry is in GUI
/// pixels.
#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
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
    let chest_screen = stack
      .get(&asset_path(CHEST_SCREEN, "textures", ".png"))
      .map(decode_png)
      .transpose()?;

    Ok(Self {
      font: Font::load(stack)?,
      chest_screen,
    })
  }
}

// Keeps only a value that loaded, so a failure is retried next time
fn cached<T>(cell: &OnceLock<T>, load: impl FnOnce() -> Result<T>) -> Result<&T> {
  if let Some(value) = cell.get() {
    return Ok(value);
  }

  let value = load()?;
  Ok(cell.get_or_init(|| value))
}

/// Draws inventories and tooltips over an [`ItemRenderer`]. The font, names and chest screen load
/// on first use, so drawing only items never needs them.
pub struct InventoryRenderer {
  items: ItemRenderer,
  names: OnceLock<Names>,
  gui: OnceLock<Gui>,
}

impl InventoryRenderer {
  pub fn new(items: ItemRenderer) -> Self {
    Self {
      items,
      names: OnceLock::new(),
      gui: OnceLock::new(),
    }
  }

  pub fn items(&self) -> &ItemRenderer {
    &self.items
  }

  fn names(&self) -> Result<&Names> {
    cached(&self.names, || load_names(self.items.stack()))
  }

  fn gui(&self) -> Result<&Gui> {
    cached(&self.gui, || Gui::load(self.items.stack()))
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
    let icon = |item: &ItemStack| self.items.render(item, size.scale, tick, skins);
    draw_slots(canvas, Some(&self.gui()?.font), slots, size, icon)
  }
}

/// Draws slots row by row, leaving out empty ones and those past the last row. Without a font,
/// it leaves out counts.
pub(crate) fn draw_slots(
  canvas: &mut RgbaImage,
  font: Option<&Font>,
  slots: &[Option<ItemStack>],
  size: &InventorySize,
  icon: impl Fn(&ItemStack) -> Result<RgbaImage>,
) -> Result<()> {
  let shown = (size.rows * size.cols) as usize;

  for (slot, item) in (0..).zip(slots.iter().take(shown)) {
    if let Some(item) = item {
      draw_slot(canvas, font, size, slot, item, &icon(item)?);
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
  let scale = size.scale;
  let (x, y) = size.slot_origin(slot);
  let source = Rect::new(0.0, 0.0, icon.width(), icon.height());
  let target = Rect::new(
    f64::from((x + 1) * scale),
    f64::from((y + 1) * scale),
    icon.width(),
    icon.height(),
  );
  draw_image(canvas, source, target, |x, y| *icon.get_pixel(x, y));

  let count = item.count.filter(|&count| count > 1);

  if let (Some(count), Some(font)) = (count, font) {
    let count = runs(&Value::from(count.to_string()), WHITE);
    let (right, top) = size.count_origin(slot);
    let options = DrawOptions {
      scale,
      shadow: true,
      tick: 0,
    };
    font.draw(
      canvas,
      &count,
      (f64::from(right) - font.width(&count), f64::from(top)),
      &options,
    );
  }

  // 1.8.9 colors the worn strip separately from the remaining durability
  let damage = item.damage.filter(|&damage| damage != 0);
  let max = max_damage(&item.id).filter(|&max| max != 0);

  if let (Some(damage), Some(max)) = (damage, max) {
    let (left, top) = (f64::from(x) + BAR_ORIGIN.0, f64::from(y) + BAR_ORIGIN.1);
    let bar =
      |width: f64, height: f64| Rect::new(left, top, width, height).scaled(f64::from(scale));
    let worn = |range: f64| f64::from(damage) * range / f64::from(max);
    let width = (BAR_WIDTH - worn(BAR_WIDTH)).round();
    let green = (255.0 - worn(255.0)).round();
    let red = 255.0 - green;

    fill_rect(canvas, bar(BAR_WIDTH, 2.0), rgb(0));
    let worn_color = Rgba([channel((red / 4.0).floor()), 64, 0, u8::MAX]);
    fill_rect(canvas, bar(BAR_WIDTH - 1.0, 1.0), worn_color);
    let left_color = Rgba([channel(red), channel(green), 0, u8::MAX]);
    fill_rect(canvas, bar(width, 1.0), left_color);
  }
}

/// Draws an inventory's frame and empty slots, and its title when there's a font.
pub(crate) fn background(
  font: Option<&Font>,
  chest_screen: Option<&RgbaImage>,
  size: &InventorySize,
) -> RgbaImage {
  let InventorySize {
    rows, cols, scale, ..
  } = *size;
  let top = size.slots_top();
  let (width, height) = size.dimensions();
  let mut canvas = RgbaImage::new(width * scale, height * scale);

  match chest_screen {
    Some(panel) if cols == 9 && rows <= 6 => {
      let texel = f64::from(panel.width()) / CHEST_SCREEN_SIZE;
      let mut strip = |from: u32, high: u32, to: u32| {
        let source = Rect::new(0.0, f64::from(from), width, high).scaled(texel);
        let target = Rect::new(0.0, f64::from(to), width, high).scaled(f64::from(scale));

        draw_image(&mut canvas, source, target, |x, y| {
          panel
            .get_pixel_checked(x, y)
            .copied()
            .unwrap_or(Rgba([0; 4]))
        });
      };

      strip(0, top, 0);
      strip(TITLE_HEIGHT, SLOT * rows, top);
      strip(CHEST_SCREEN_BOTTOM, EDGE, top + SLOT * rows);
    }
    _ => {
      for (rect, color) in [
        ((1, 0, width - 2, height), 0x00_00_00),
        ((0, 1, width, height - 2), 0x00_00_00),
        ((1, 1, width - 2, height - 2), 0x55_55_55),
        ((1, 1, width - 3, height - 3), 0xff_ff_ff),
        ((3, 3, width - 6, height - 6), 0xc6_c6_c6),
      ] {
        fill(&mut canvas, scale, rect, rgb(color));
      }

      for slot in 0..rows * cols {
        let (x, y) = size.slot_origin(slot);

        for (rect, color) in [
          ((x, y, SLOT, SLOT), 0x37_37_37),
          ((x + 1, y + 1, SLOT - 1, SLOT - 1), 0xff_ff_ff),
          ((x + 1, y + 1, SLOT - 2, SLOT - 2), 0x8b_8b_8b),
        ] {
          fill(&mut canvas, scale, rect, rgb(color));
        }
      }
    }
  }

  if let (Some(title), Some(font)) = (size.title(), font) {
    let (x, y) = TITLE_ORIGIN;
    let options = DrawOptions {
      scale,
      shadow: false,
      tick: 0,
    };
    let title = runs(&Value::from(title), TITLE_COLOR);
    font.draw(&mut canvas, &title, (f64::from(x), f64::from(y)), &options);
  }

  canvas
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
