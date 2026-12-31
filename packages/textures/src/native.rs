use std::collections::HashMap;
use std::io::Cursor;
use std::path::Path;
use std::sync::Arc;

use image::ImageFormat;
use napi::bindgen_prelude::*;
use napi_derive::napi;

use crate::{ItemRenderer, ItemStack, Pack, PackStack, Skins};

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
    let mut packs = Vec::new();

    for path in &self.packs {
      let pack = Pack::open(Path::new(path))
        .map_err(|error| Error::from_reason(format!("TexturesError: {path}: {error}")))?;

      packs.push(pack);
    }

    Ok(ItemRenderer::new(PackStack::new(packs)))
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
  skins: Skins,
  code: Option<&'static str>,
}

impl Task for RenderTask {
  type Output = Vec<u8>;
  type JsValue = Buffer;

  fn compute(&mut self) -> Result<Self::Output> {
    let icon = self
      .renderer
      .render(&self.item, self.scale, &self.skins)
      .inspect_err(|error| self.code = Some(error.into()))?;

    let mut png = Vec::new();
    icon
      .write_to(&mut Cursor::new(&mut png), ImageFormat::Png)
      .map_err(crate::Error::from)?;

    Ok(png)
  }

  fn resolve(&mut self, _: Env, png: Self::Output) -> Result<Self::JsValue> {
    Ok(png.into())
  }

  fn reject(&mut self, env: Env, error: Error) -> Result<Self::JsValue> {
    let Some(code) = self.code else {
      return Err(error);
    };

    let coded = JsError::from(Error::new(code, error.reason)).into_unknown(env);
    Err(Error::from(coded))
  }
}

#[napi]
impl Textures {
  /// Loads 26.3 packs from folders or zip and jar files, lowest priority first. The first has to
  /// be the game's own, which defines its items.
  #[napi(ts_return_type = "Promise<Textures>")]
  pub fn load(packs: Vec<String>) -> AsyncTask<LoadTask> {
    AsyncTask::new(LoadTask { packs })
  }

  /// Draws an item as a PNG, `16 * scale` pixels square. A player head with a `skin` URL needs that
  /// skin's PNG in `skins`.
  #[napi(ts_return_type = "Promise<Buffer>")]
  pub fn render_item(
    &self,
    item: ItemStack,
    scale: u32,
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
      skins,
      code: None,
    })
  }
}
