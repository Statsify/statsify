//! The browser's API. Packs come in as zip bytes and items as JSON, and images go out as RGBA for
//! `ImageData`.

use image::RgbaImage;
use wasm_bindgen::prelude::*;
use wasm_bindgen::Clamped;

use crate::glint::MS_PER_TICK;
use crate::tooltip::PADDING;
use crate::{
  AtlasRenderer, InventoryRenderer, InventorySize, ItemRenderer, ItemStack, Pack, PackStack, Skins,
  LAYOUTS, TITLE_ORIGIN,
};

/// A resource pack read from a zip or jar.
#[wasm_bindgen(js_name = Pack)]
pub struct ZipPack(Pack);

#[wasm_bindgen(js_class = Pack)]
impl ZipPack {
  #[wasm_bindgen(constructor)]
  pub fn new(name: String, zip: &[u8]) -> Result<ZipPack, JsError> {
    Ok(Self(Pack::from_zip(name, zip)?))
  }
}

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

  /// A copy of the pixels, four bytes each and not premultiplied.
  #[wasm_bindgen(getter, unchecked_return_type = "Uint8ClampedArray<ArrayBuffer>")]
  pub fn rgba(&self) -> Clamped<Vec<u8>> {
    Clamped(self.0.as_raw().clone())
  }

  /// The pixels as `rgba` gives them, without the copy it makes. This frees the image, so read
  /// its size first.
  #[wasm_bindgen(js_name = intoRgba, unchecked_return_type = "Uint8ClampedArray<ArrayBuffer>")]
  pub fn into_rgba(self) -> Clamped<Vec<u8>> {
    Clamped(self.0.into_raw())
  }
}

/// An inventory's slots and title, and how many pixels make a GUI pixel. Its geometry is in GUI
/// pixels.
#[wasm_bindgen(js_name = InventorySize)]
pub struct Size(InventorySize);

#[wasm_bindgen(js_class = InventorySize)]
impl Size {
  #[wasm_bindgen(constructor)]
  pub fn new(rows: u32, cols: u32, scale: u32, title: Option<String>) -> Size {
    Self(InventorySize {
      rows,
      cols,
      scale,
      title,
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
  pub fn title(&self) -> Option<String> {
    self.0.title.clone()
  }

  #[wasm_bindgen(getter)]
  pub fn width(&self) -> u32 {
    self.0.dimensions().0
  }

  #[wasm_bindgen(getter)]
  pub fn height(&self) -> u32 {
    self.0.dimensions().1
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

/// The rows and columns of a layout `<mc-inventory>` takes by name.
#[wasm_bindgen]
pub fn layout(name: &str) -> Option<Vec<u32>> {
  let layout = LAYOUTS.iter().find(|layout| layout.name == name)?;
  Some(vec![layout.rows, layout.cols])
}

/// Where an inventory's title starts, x then y, in GUI pixels.
#[wasm_bindgen(js_name = titleOrigin)]
pub fn title_origin() -> Vec<u32> {
  vec![TITLE_ORIGIN.0, TITLE_ORIGIN.1]
}

/// GUI pixels from a tooltip's edge to its text.
#[wasm_bindgen(js_name = tooltipPadding)]
pub fn tooltip_padding() -> f64 {
  PADDING
}

#[wasm_bindgen(js_name = msPerTick)]
pub fn ms_per_tick() -> f64 {
  MS_PER_TICK
}

enum Renderer {
  Packs(InventoryRenderer),
  Atlas(AtlasRenderer),
}

/// Draws items, inventories and tooltips from packs or from an atlas. Items are JSON in the shape
/// of the Node binding's `ItemStack`.
#[wasm_bindgen]
pub struct Textures {
  renderer: Renderer,
  skins: Skins,
}

fn item(json: &str) -> Result<ItemStack, JsError> {
  Ok(serde_json::from_str(json)?)
}

fn slots(json: &str) -> Result<Vec<Option<ItemStack>>, JsError> {
  Ok(serde_json::from_str(json)?)
}

#[wasm_bindgen]
impl Textures {
  fn new(renderer: Renderer) -> Self {
    Self {
      renderer,
      skins: Skins::new(),
    }
  }

  /// Draws from packs, lowest priority first. One must be a 26.3 pack, which has the item model
  /// definitions.
  #[wasm_bindgen(js_name = fromPacks)]
  pub fn from_packs(packs: Vec<ZipPack>) -> Result<Textures, JsError> {
    let packs = packs.into_iter().map(|pack| pack.0).collect();
    let items = ItemRenderer::new(PackStack::new(packs)?);
    Ok(Self::new(Renderer::Packs(InventoryRenderer::new(items))))
  }

  /// Draws from an atlas: the JSON and PNG the Node binding's `atlas` made.
  #[wasm_bindgen(js_name = fromAtlas)]
  pub fn from_atlas(json: &str, png: &[u8]) -> Result<Textures, JsError> {
    Ok(Self::new(Renderer::Atlas(AtlasRenderer::load(json, png)?)))
  }

  /// Whether it draws text. An atlas has no font, so a page draws its titles, counts and
  /// tooltips.
  #[wasm_bindgen(getter, js_name = hasFont)]
  pub fn has_font(&self) -> bool {
    matches!(self.renderer, Renderer::Packs(_))
  }

  /// Keeps a skin's PNG for the player heads that give its URL.
  #[wasm_bindgen(js_name = addSkin)]
  pub fn add_skin(&mut self, url: String, png: Vec<u8>) {
    self.skins.insert(url, png);
  }

  /// Draws an item, `16 * scale` pixels square, at a game tick (20 a second).
  #[wasm_bindgen(js_name = renderItem)]
  pub fn render_item(&self, item: &str, scale: u32, tick: u32) -> Result<Pixels, JsError> {
    let item = self::item(item)?;

    let image = match &self.renderer {
      Renderer::Packs(renderer) => renderer.items().render(&item, scale, tick, &self.skins),
      Renderer::Atlas(atlas) => atlas.render(&item, scale, tick, &self.skins),
    }?;

    Ok(Pixels(image))
  }

  /// Draws slots, a JSON array with null for each empty one, in a chest screen.
  #[wasm_bindgen(js_name = renderInventory)]
  pub fn render_inventory(&self, slots: &str, size: &Size, tick: u32) -> Result<Pixels, JsError> {
    let slots = self::slots(slots)?;

    let image = match &self.renderer {
      Renderer::Packs(renderer) => renderer.render(&slots, &size.0, tick, &self.skins),
      Renderer::Atlas(atlas) => atlas.render_inventory(&slots, &size.0, tick, &self.skins),
    }?;

    Ok(Pixels(image))
  }

  /// Draws slots over a copy of an inventory `renderInventory` drew, so a page can redraw only
  /// the slots that animate.
  #[wasm_bindgen(js_name = drawSlots)]
  pub fn draw_slots(
    &self,
    inventory: &Pixels,
    slots: &str,
    size: &Size,
    tick: u32,
  ) -> Result<Pixels, JsError> {
    let slots = self::slots(slots)?;
    let mut canvas = inventory.0.clone();

    match &self.renderer {
      Renderer::Packs(renderer) => {
        renderer.draw_slots(&mut canvas, &slots, &size.0, tick, &self.skins)
      }
      Renderer::Atlas(atlas) => atlas.draw_slots(&mut canvas, &slots, &size.0, tick, &self.skins),
    }?;

    Ok(Pixels(canvas))
  }

  /// Draws an item's tooltip, `scale` pixels to a GUI pixel. An atlas has no font for it.
  #[wasm_bindgen(js_name = renderTooltip)]
  pub fn render_tooltip(&self, item: &str, scale: u32, tick: u32) -> Result<Pixels, JsError> {
    let Renderer::Packs(renderer) = &self.renderer else {
      return Err(JsError::new(
        "An atlas has no font, so a page draws tooltips from tooltipLines",
      ));
    };

    Ok(Pixels(renderer.render_tooltip(
      &self::item(item)?,
      scale,
      tick,
    )?))
  }

  /// An item's tooltip as a JSON array of text components, its name first.
  #[wasm_bindgen(js_name = tooltipLines)]
  pub fn tooltip_lines(&self, item: &str) -> Result<String, JsError> {
    let item = self::item(item)?;

    let lines = match &self.renderer {
      Renderer::Packs(renderer) => renderer.tooltip_lines(&item),
      Renderer::Atlas(atlas) => atlas.tooltip_lines(&item),
    }?;

    Ok(serde_json::to_string(&lines)?)
  }

  /// Whether the item looks different from tick to tick, from its glint or animated textures.
  pub fn animates(&self, item: &str) -> Result<bool, JsError> {
    let item = self::item(item)?;

    Ok(match &self.renderer {
      Renderer::Packs(renderer) => renderer.items().animates(&item)?,
      Renderer::Atlas(atlas) => atlas.animates(&item),
    })
  }
}
