use std::collections::HashMap;
use std::io::Cursor;
use std::path::Path;
use std::sync::Arc;

use image::{ImageFormat, RgbaImage};
use napi::bindgen_prelude::*;
use napi_derive::napi;

use crate::{InventoryRenderer, InventorySize, ItemRenderer, ItemStack, Pack, PackStack, Skins};

/// Draws items, inventories and tooltips from a stack of resource packs.
#[napi]
pub struct Textures {
  renderer: Arc<InventoryRenderer>,
}

pub struct LoadTask {
  packs: Vec<String>,
}

impl Task for LoadTask {
  type Output = InventoryRenderer;
  type JsValue = Textures;

  fn compute(&mut self) -> Result<Self::Output> {
    let packs = self
      .packs
      .iter()
      .map(|path| Pack::open(Path::new(path)))
      .collect::<crate::Result<Vec<_>>>()?;

    let items = ItemRenderer::new(PackStack::new(packs)?);
    Ok(InventoryRenderer::new(items))
  }

  fn resolve(&mut self, _: Env, renderer: Self::Output) -> Result<Self::JsValue> {
    Ok(Textures {
      renderer: Arc::new(renderer),
    })
  }
}

type Draw = Box<dyn Fn(&InventoryRenderer) -> crate::Result<RgbaImage> + Send>;

pub struct DrawTask {
  renderer: Arc<InventoryRenderer>,
  draw: Draw,
}

impl Task for DrawTask {
  type Output = Vec<u8>;
  type JsValue = Buffer;

  fn compute(&mut self) -> Result<Self::Output> {
    let image = (self.draw)(&self.renderer)?;

    let mut png = Vec::new();
    image
      .write_to(&mut Cursor::new(&mut png), ImageFormat::Png)
      .map_err(crate::Error::from)?;

    Ok(png)
  }

  fn resolve(&mut self, _: Env, png: Self::Output) -> Result<Self::JsValue> {
    Ok(png.into())
  }
}

fn skins(skins: Option<HashMap<String, Uint8Array>>) -> Skins {
  skins
    .into_iter()
    .flatten()
    .map(|(url, png)| (url, png.to_vec()))
    .collect()
}

#[napi]
impl Textures {
  /// Loads packs from folders or zip and jar files, lowest priority first. One must be a 26.3
  /// pack, which has the item model definitions.
  #[napi(ts_return_type = "Promise<Textures>")]
  pub fn load(packs: Vec<String>) -> AsyncTask<LoadTask> {
    AsyncTask::new(LoadTask { packs })
  }

  fn draw(
    &self,
    draw: impl Fn(&InventoryRenderer) -> crate::Result<RgbaImage> + Send + 'static,
  ) -> AsyncTask<DrawTask> {
    AsyncTask::new(DrawTask {
      renderer: Arc::clone(&self.renderer),
      draw: Box::new(draw),
    })
  }

  /// Draws an item as a PNG, `16 * scale` pixels square, at a game tick (20 a second). A player
  /// head with a `skin` URL needs that skin's PNG in `skins`.
  #[napi(ts_return_type = "Promise<Buffer>")]
  pub fn render_item(
    &self,
    item: ItemStack,
    scale: u32,
    tick: Option<u32>,
    skins: Option<HashMap<String, Uint8Array>>,
  ) -> AsyncTask<DrawTask> {
    let skins = self::skins(skins);
    let tick = tick.unwrap_or(0);
    self.draw(move |renderer| renderer.items().render(&item, scale, tick, &skins))
  }

  /// Draws slots in a chest screen as a PNG, row by row, leaving out those past the last row.
  /// `size.scale` pixels make a GUI pixel. Player heads take their skins as `renderItem`'s do.
  #[napi(ts_return_type = "Promise<Buffer>")]
  pub fn render_inventory(
    &self,
    slots: Vec<Option<ItemStack>>,
    size: InventorySize,
    tick: Option<u32>,
    skins: Option<HashMap<String, Uint8Array>>,
  ) -> AsyncTask<DrawTask> {
    let skins = self::skins(skins);
    let tick = tick.unwrap_or(0);
    self.draw(move |renderer| renderer.render(&slots, &size, tick, &skins))
  }

  /// Draws an item's tooltip as a PNG, `scale` pixels to a GUI pixel.
  #[napi(ts_return_type = "Promise<Buffer>")]
  pub fn render_tooltip(
    &self,
    item: ItemStack,
    scale: u32,
    tick: Option<u32>,
  ) -> AsyncTask<DrawTask> {
    let tick = tick.unwrap_or(0);
    self.draw(move |renderer| renderer.render_tooltip(&item, scale, tick))
  }

  /// An item's tooltip as text components, its name first.
  #[napi(ts_return_type = "TextComponent[]")]
  pub fn tooltip_lines(&self, item: ItemStack) -> Result<Vec<serde_json::Value>> {
    Ok(self.renderer.tooltip_lines(&item)?)
  }

  /// Whether the item looks different from tick to tick, from its glint or animated textures.
  #[napi]
  pub fn animates(&self, item: ItemStack) -> Result<bool> {
    Ok(self.renderer.items().animates(&item)?)
  }
}
