use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder, ImageFormat, RgbaImage};
use napi::bindgen_prelude::*;
use napi_derive::napi;

use crate::canvas::decode_png;
use crate::{
  legacy_tooltip_background, render_flat_icon, FlatIcon, InventoryRenderer, InventorySize,
  ItemRenderer, ItemStack, Pack, PackStack, Skins,
};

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

type Draw = Box<dyn Fn() -> crate::Result<RgbaImage> + Send>;

pub struct DrawTask {
  draw: Draw,
}

fn draw(draw: impl Fn() -> crate::Result<RgbaImage> + Send + 'static) -> AsyncTask<DrawTask> {
  AsyncTask::new(DrawTask {
    draw: Box::new(draw),
  })
}

impl Task for DrawTask {
  type Output = Vec<u8>;
  type JsValue = Buffer;

  fn compute(&mut self) -> Result<Self::Output> {
    let image = (self.draw)()?;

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

#[napi(object)]
pub struct AtlasFiles {
  pub png: Buffer,
  /// Where each icon and texture sits in the PNG, for the caller to add the PNG's name to.
  pub json: String,
  /// The items left out, each with the error that stopped it.
  pub skipped: Vec<String>,
}

pub struct AtlasTask {
  renderer: Arc<InventoryRenderer>,
  scales: Vec<u32>,
}

impl Task for AtlasTask {
  type Output = (Vec<u8>, String, Vec<String>);
  type JsValue = AtlasFiles;

  fn compute(&mut self) -> Result<Self::Output> {
    let atlas = self.renderer.items().atlas(&self.scales)?;
    let json = atlas
      .json()
      .map_err(|error| Error::from_reason(error.to_string()))?;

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

  fn draw(
    &self,
    draw: impl Fn(&InventoryRenderer) -> crate::Result<RgbaImage> + Send + 'static,
  ) -> AsyncTask<DrawTask> {
    let renderer = Arc::clone(&self.renderer);
    self::draw(move || draw(&renderer))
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

  /// Draws the sprites 26.3 puts behind a tooltip as a PNG, `width` × `height` pixels, reaching 12
  /// pixels past the text on every side. They're a `tooltip_style`'s sprites, or the default ones
  /// when the packs don't have that style.
  #[napi(ts_return_type = "Promise<Buffer>")]
  pub fn render_tooltip_background(
    &self,
    width: u32,
    height: u32,
    style: Option<String>,
  ) -> AsyncTask<DrawTask> {
    self.draw(move |renderer| renderer.render_tooltip_background(width, height, style.as_deref()))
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

/// Draws 1.8's tooltip frame as a PNG, around the text that `Textures.renderTooltipBackground`
/// would draw a background of this size behind.
#[napi(ts_return_type = "Promise<Buffer>")]
pub fn render_legacy_tooltip_background(width: u32, height: u32) -> AsyncTask<DrawTask> {
  draw(move || Ok(legacy_tooltip_background(width, height)))
}

/// Draws 1.8's item icons flat from a 1.8 pack folder's textures, which it reads as it draws.
#[napi]
pub struct FlatIcons {
  textures: Arc<PathBuf>,
}

#[napi]
impl FlatIcons {
  #[napi(constructor)]
  pub fn new(pack: String) -> Self {
    Self {
      textures: Arc::new(Path::new(&pack).join("assets/minecraft/textures")),
    }
  }

  /// Draws an icon as a PNG, `16 * scale` pixels square, with 1.8's glint on enchanted layers. A
  /// head's skin URL needs that skin's PNG in `skins`.
  #[napi(
    ts_args_type = "icon: FlatIcon, scale: number, enchanted?: boolean | undefined | null, skins?: Record<string, Uint8Array> | undefined | null",
    ts_return_type = "Promise<Buffer>"
  )]
  pub fn render(
    &self,
    icon: serde_json::Value,
    scale: u32,
    enchanted: Option<bool>,
    skins: Option<HashMap<String, Uint8Array>>,
  ) -> Result<AsyncTask<DrawTask>> {
    let icon: FlatIcon = serde_json::from_value(icon)
      .map_err(|error| Error::new(Status::InvalidArg, format!("Invalid flat icon: {error}")))?;
    let textures = Arc::clone(&self.textures);
    let skins = self::skins(skins);
    let enchanted = enchanted == Some(true);

    Ok(draw(move || {
      let read = |path: &str| {
        let file = textures.join(format!("{path}.png"));
        let png = std::fs::read(&file).map_err(|error| match error.kind() {
          std::io::ErrorKind::NotFound => {
            crate::Error::MissingTexture(file.to_string_lossy().into_owned())
          }
          _ => error.into(),
        })?;
        Ok(decode_png(&png)?)
      };

      render_flat_icon(&icon, scale, enchanted, read, &skins)
    }))
  }
}

/// A file in a zip or jar, or null when it has none at that path.
#[napi]
pub fn read_zip_file(zip: Uint8Array, path: String) -> Result<Option<Buffer>> {
  let mut archive = zip::ZipArchive::new(Cursor::new(&*zip)).map_err(crate::Error::from)?;

  let mut file = match archive.by_name(&path) {
    Ok(file) => file,
    Err(zip::result::ZipError::FileNotFound) => return Ok(None),
    Err(error) => return Err(crate::Error::from(error).into()),
  };

  let mut bytes = Vec::new();
  file.read_to_end(&mut bytes).map_err(crate::Error::from)?;
  Ok(Some(bytes.into()))
}
