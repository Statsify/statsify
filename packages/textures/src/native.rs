use std::collections::HashMap;
use std::io::Cursor;
use std::path::Path;
use std::sync::Arc;

use image::ImageFormat;
use napi::bindgen_prelude::*;
use napi_derive::napi;

use crate::{ItemRenderer, ItemStack, Pack, PackStack, Skins};

/// Draws items from a stack of resource packs.
#[napi]
pub struct Textures {
  renderer: Arc<ItemRenderer>,
}

pub struct LoadTask {
  packs: Vec<String>,
}

impl Task for LoadTask {
  type Output = ItemRenderer;
  type JsValue = Textures;

  fn compute(&mut self) -> Result<Self::Output> {
    let packs = self
      .packs
      .iter()
      .map(|path| Pack::open(Path::new(path)))
      .collect::<crate::Result<Vec<_>>>()?;

    Ok(ItemRenderer::new(PackStack::new(packs)?))
  }

  fn resolve(&mut self, _: Env, renderer: Self::Output) -> Result<Self::JsValue> {
    Ok(Textures {
      renderer: Arc::new(renderer),
    })
  }
}

pub struct RenderTask {
  renderer: Arc<ItemRenderer>,
  item: ItemStack,
  scale: u32,
  tick: u32,
  skins: Skins,
}

impl Task for RenderTask {
  type Output = Vec<u8>;
  type JsValue = Buffer;

  fn compute(&mut self) -> Result<Self::Output> {
    let icon = self
      .renderer
      .render(&self.item, self.scale, self.tick, &self.skins)?;

    let mut png = Vec::new();
    icon
      .write_to(&mut Cursor::new(&mut png), ImageFormat::Png)
      .map_err(crate::Error::from)?;

    Ok(png)
  }

  fn resolve(&mut self, _: Env, png: Self::Output) -> Result<Self::JsValue> {
    Ok(png.into())
  }
}

#[napi]
impl Textures {
  /// Loads packs from folders or zip and jar files, lowest priority first. One must be a 26.3
  /// pack, which has the item model definitions.
  #[napi(ts_return_type = "Promise<Textures>")]
  pub fn load(packs: Vec<String>) -> AsyncTask<LoadTask> {
    AsyncTask::new(LoadTask { packs })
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
  ) -> AsyncTask<RenderTask> {
    let skins = skins
      .into_iter()
      .flatten()
      .map(|(url, png)| (url, png.to_vec()))
      .collect();

    AsyncTask::new(RenderTask {
      renderer: Arc::clone(&self.renderer),
      item,
      scale,
      tick: tick.unwrap_or(0),
      skins,
    })
  }

  /// Whether the item looks different from tick to tick, from its glint or animated textures.
  #[napi]
  pub fn animates(&self, item: ItemStack) -> Result<bool> {
    Ok(self.renderer.animates(&item)?)
  }
}
