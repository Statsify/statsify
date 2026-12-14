use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::Path;
use std::sync::Arc;

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder, ImageFormat};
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
  code: Option<&'static str>,
}

impl Task for RenderTask {
  type Output = Vec<u8>;
  type JsValue = Buffer;

  fn compute(&mut self) -> Result<Self::Output> {
    let icon = self
      .renderer
      .render(&self.item, self.scale, self.tick, &self.skins)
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

#[napi(object)]
pub struct AtlasFiles {
  pub png: Buffer,
  /// Where each icon and texture sits in the PNG, for the caller to add the PNG's name to.
  pub json: String,
  /// The items left out, each with the error that stopped it.
  pub skipped: Vec<String>,
}

pub struct AtlasTask {
  renderer: Arc<ItemRenderer>,
  scales: Vec<u32>,
}

impl Task for AtlasTask {
  type Output = (Vec<u8>, String, Vec<String>);
  type JsValue = AtlasFiles;

  fn compute(&mut self) -> Result<Self::Output> {
    let atlas = self.renderer.atlas(&self.scales)?;
    let json =
      serde_json::to_string(&atlas.map).map_err(|error| Error::from_reason(error.to_string()))?;

    let mut png = Vec::new();
    let (width, height) = atlas.image.dimensions();
    PngEncoder::new_with_quality(&mut png, CompressionType::Best, FilterType::Adaptive)
      .write_image(&atlas.image, width, height, ExtendedColorType::Rgba8)
      .map_err(crate::Error::from)?;

    Ok((png, json, atlas.skipped))
  }

  fn resolve(&mut self, _: Env, (png, json, skipped): Self::Output) -> Result<Self::JsValue> {
    Ok(AtlasFiles {
      png: png.into(),
      json,
      skipped,
    })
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
      code: None,
    })
  }

  /// Draws every item the packs define into one PNG: flat icons at scale 1 and the rest at each of
  /// `scales`, with the textures a page needs to draw dyed and potion items, player heads, banners
  /// and shields itself.
  #[napi(ts_return_type = "Promise<AtlasFiles>")]
  pub fn atlas(&self, scales: Vec<u32>) -> AsyncTask<AtlasTask> {
    AsyncTask::new(AtlasTask {
      renderer: Arc::clone(&self.renderer),
      scales,
    })
  }
}

/// A file in a zip or jar, or null when it has none at that path.
#[napi]
pub fn read_zip_file(zip: &[u8], path: String) -> Result<Option<Buffer>> {
  let mut archive = zip::ZipArchive::new(Cursor::new(zip)).map_err(crate::Error::from)?;

  let mut file = match archive.by_name(&path) {
    Ok(file) => file,
    Err(zip::result::ZipError::FileNotFound) => return Ok(None),
    Err(error) => return Err(crate::Error::from(error).into()),
  };

  let mut bytes = Vec::new();
  file.read_to_end(&mut bytes).map_err(crate::Error::from)?;
  Ok(Some(bytes.into()))
}
