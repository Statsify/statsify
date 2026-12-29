use image::RgbaImage;
use wasm_bindgen::prelude::*;
use wasm_bindgen::Clamped;

use crate::canvas::read_png;
use crate::glint::MS_PER_TICK;
use crate::{AtlasRenderer, InventorySize, ItemStack, Skins};

/// An image as `ImageData` takes it.
#[wasm_bindgen]
pub struct Pixels(RgbaImage);

#[wasm_bindgen]
impl Pixels {
  #[wasm_bindgen(getter)]
  pub fn width(&self) -> u32 {
    self.0.width()
  }

  #[wasm_bindgen(getter)]
  pub fn height(&self) -> u32 {
    self.0.height()
  }

  /// The pixels, four bytes each and not premultiplied. This frees the image, so read its size
  /// first.
  #[wasm_bindgen(js_name = intoRgba, unchecked_return_type = "Uint8ClampedArray<ArrayBuffer>")]
  pub fn into_rgba(self) -> Clamped<Vec<u8>> {
    Clamped(self.0.into_raw())
  }
}

/// An inventory's slots, whether it has a title, and how many pixels make a GUI pixel. Its geometry
/// is in GUI pixels.
#[wasm_bindgen(js_name = InventorySize)]
pub struct Size(InventorySize);

#[wasm_bindgen(js_class = InventorySize)]
impl Size {
  #[wasm_bindgen(constructor)]
  pub fn new(rows: u32, cols: u32, scale: u32, titled: bool) -> Size {
    Self(InventorySize {
      rows,
      cols,
      scale,
      titled,
    })
  }

  #[wasm_bindgen(getter)]
  pub fn rows(&self) -> u32 {
    self.0.rows
  }

  #[wasm_bindgen(getter)]
  pub fn cols(&self) -> u32 {
    self.0.cols
  }

  #[wasm_bindgen(getter)]
  pub fn scale(&self) -> u32 {
    self.0.scale
  }

  #[wasm_bindgen(getter)]
  pub fn width(&self) -> u32 {
    self.0.dimensions().0
  }

  /// A slot's top left corner, x then y.
  #[wasm_bindgen(js_name = slotOrigin)]
  pub fn slot_origin(&self, slot: u32) -> Vec<u32> {
    let (x, y) = self.0.slot_origin(slot);
    vec![x, y]
  }

  /// Where a slot's count ends on the right, and its top.
  #[wasm_bindgen(js_name = countOrigin)]
  pub fn count_origin(&self, slot: u32) -> Vec<u32> {
    let (right, top) = self.0.count_origin(slot);
    vec![right, top]
  }

  #[wasm_bindgen(js_name = slotAt)]
  pub fn slot_at(&self, x: f64, y: f64) -> Option<u32> {
    self.0.slot_at(x, y)
  }
}

/// Where an inventory's title starts, x then y, in GUI pixels.
#[wasm_bindgen(js_name = titleOrigin)]
pub fn title_origin() -> Vec<u32> {
  let (x, y) = InventorySize::TITLE_ORIGIN;
  vec![x, y]
}

#[wasm_bindgen(js_name = msPerTick)]
pub fn ms_per_tick() -> f64 {
  MS_PER_TICK
}

/// Draws items and inventories from an atlas. Items are JSON in the shape
/// of the Node binding's `ItemStack`.
#[wasm_bindgen]
pub struct Textures {
  atlas: AtlasRenderer,
  skins: Skins,
}

#[wasm_bindgen]
impl Textures {
  /// Takes the JSON and PNG the Node binding's `atlas` made.
  #[wasm_bindgen(constructor)]
  pub fn new(json: &str, png: &[u8]) -> Result<Textures, JsError> {
    Ok(Self {
      atlas: AtlasRenderer::load(json, png)?,
      skins: Skins::new(),
    })
  }

  /// Keeps a skin's PNG for the player heads that give its URL.
  #[wasm_bindgen(js_name = addSkin)]
  pub fn add_skin(&mut self, url: String, png: Vec<u8>) -> Result<(), JsError> {
    read_png(&png)?;
    self.skins.insert(url, png);
    Ok(())
  }

  /// Draws an item, `16 * scale` pixels square, at a game tick (20 a second).
  #[wasm_bindgen(js_name = renderItem)]
  pub fn render_item(&self, item: &str, scale: u32, tick: u32) -> Result<Pixels, JsError> {
    let item: ItemStack = serde_json::from_str(item)?;

    Ok(Pixels(self.atlas.render(
      &item,
      scale,
      tick,
      &self.skins,
    )?))
  }

  /// Draws slots, a JSON array with null for each empty one, in a chest screen.
  #[wasm_bindgen(js_name = renderInventory)]
  pub fn render_inventory(&self, slots: &str, size: &Size, tick: u32) -> Result<Pixels, JsError> {
    let slots: Vec<Option<ItemStack>> = serde_json::from_str(slots)?;

    let image = self
      .atlas
      .render_inventory(&slots, &size.0, tick, &self.skins)?;

    Ok(Pixels(image))
  }

  /// Draws slots over a copy of an inventory `renderInventory` drew, so a page can redraw only
  /// the slots whose glint moves.
  #[wasm_bindgen(js_name = drawSlots)]
  pub fn draw_slots(
    &self,
    inventory: &Pixels,
    slots: &str,
    size: &Size,
    tick: u32,
  ) -> Result<Pixels, JsError> {
    let slots: Vec<Option<ItemStack>> = serde_json::from_str(slots)?;
    let mut canvas = inventory.0.clone();

    self
      .atlas
      .draw_slots(&mut canvas, &slots, &size.0, tick, &self.skins)?;

    Ok(Pixels(canvas))
  }

  /// An item's tooltip in § codes, its name first.
  #[wasm_bindgen(js_name = tooltipLines)]
  pub fn tooltip_lines(&self, item: &str) -> Result<Vec<String>, JsError> {
    let item: ItemStack = serde_json::from_str(item)?;

    Ok(self.atlas.tooltip_lines(&item)?)
  }

  /// Whether the atlas has the item, since its build leaves out those it can't draw.
  pub fn draws(&self, item: &str) -> Result<bool, JsError> {
    Ok(self.atlas.has(&serde_json::from_str(item)?))
  }
}
