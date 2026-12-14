use std::collections::HashMap;

use image::RgbaImage;
use once_cell::sync::OnceCell;

use crate::canvas::{draw_over, mix, tinted};
use crate::glint::{self, Glint, GLINT, LEGACY_GLINT};
use crate::items::{resolve, Layer};
use crate::pack::asset_path;
use crate::raster::{rasterize, Quad};
use crate::special;
use crate::textures::{self, texture, Source};
use crate::tint::TintSource;
use crate::{ItemStack, PackStack, Result};

/// Skin PNGs by the URL items give them under.
pub type Skins = HashMap<String, Vec<u8>>;

const SIZE: u32 = 16;

pub struct ItemRenderer {
  stack: PackStack,
  legacy_glint: bool,
  glint: OnceCell<Glint>,
}

impl ItemRenderer {
  pub fn new(stack: PackStack) -> Self {
    let legacy = asset_path(LEGACY_GLINT, "textures", ".png");
    let modern = asset_path(GLINT, "textures", ".png");

    let legacy_glint = stack
      .packs()
      .iter()
      .rev()
      .find(|pack| pack.has(&legacy) || pack.has(&modern))
      .is_some_and(|pack| pack.has(&legacy));

    Self {
      stack,
      legacy_glint,
      glint: OnceCell::new(),
    }
  }

  pub(crate) fn stack(&self) -> &PackStack {
    &self.stack
  }

  pub(crate) fn legacy_glint(&self) -> bool {
    self.legacy_glint
  }

  pub fn render(
    &self,
    item: &ItemStack,
    scale: u32,
    tick: u32,
    skins: &Skins,
  ) -> Result<RgbaImage> {
    let tick = f64::from(tick);
    let layers = resolve(&self.stack, item)?;
    let mut icon = draw(&self.stack, &layers, item, scale, tick, skins)?;

    if item.enchanted == Some(true) {
      self.glint()?.draw(&mut icon, tick);
    }

    Ok(icon)
  }

  /// Whether the item looks different from tick to tick, from its glint or animated textures.
  pub fn animates(&self, item: &ItemStack) -> Result<bool> {
    if item.enchanted == Some(true) {
      return Ok(true);
    }

    for layer in resolve(&self.stack, item)? {
      for id in layer.texture_ids() {
        if textures::animates(&self.stack, id)? {
          return Ok(true);
        }
      }
    }

    Ok(false)
  }

  fn glint(&self) -> Result<&Glint> {
    self.glint.get_or_try_init(|| {
      let texture = texture(&self.stack, glint::texture_id(self.legacy_glint))?;
      Ok(Glint::new(&texture, self.legacy_glint))
    })
  }
}

/// Draws an item's layers, without its glint.
pub(crate) fn draw(
  source: &impl Source,
  layers: &[Layer],
  item: &ItemStack,
  scale: u32,
  tick: f64,
  skins: &Skins,
) -> Result<RgbaImage> {
  let textures = layers
    .iter()
    .map(|layer| {
      let ids = layer.texture_ids();
      ids.iter().map(|id| source.texture(id)).collect()
    })
    .collect::<Result<Vec<Vec<_>>>>()?;

  let grass = layers
    .iter()
    .any(|layer| layer.tints.iter().any(TintSource::is_grass))
    .then(|| texture(source, "colormap/grass"))
    .transpose()?;

  let paint = |tick: f64| -> Result<RgbaImage> {
    let size = SIZE * scale;
    let mut canvas = RgbaImage::new(size, size);

    for (layer, textures) in layers.iter().zip(&textures) {
      let colors = layer
        .tints
        .iter()
        .map(|tint| tint.color(item, grass.as_ref()))
        .collect::<Result<Vec<_>>>()?;

      let model = &layer.model;

      if model.generated && layer.special.is_none() {
        for (index, texture) in textures.iter().enumerate() {
          let pixels = texture.at(tick);

          match colors.get(index) {
            Some(&color) => draw_over(&mut canvas, &tinted(&pixels, color)),
            None => draw_over(&mut canvas, &pixels),
          }
        }

        continue;
      }

      let mut draw_quads = |quads: &[Quad], textures: &[RgbaImage], tints: &[u32]| {
        let gui = model.gui.as_ref();
        let pixels = rasterize(quads, textures, tints, gui, model.gui_light, scale);
        draw_over(&mut canvas, &pixels);
      };

      match &layer.special {
        Some(special) => {
          for pass in special::passes(source, special, item, skins)? {
            draw_quads(&pass.quads, &pass.textures, &pass.tints);
          }
        }
        None => {
          let frames: Vec<_> = textures.iter().map(|texture| texture.at(tick)).collect();
          draw_quads(&model.quads, &frames, &colors);
        }
      }
    }

    Ok(canvas)
  };

  let frames: Vec<_> = textures
    .iter()
    .flatten()
    .filter_map(|texture| texture.frame(tick))
    .collect();

  // Fading between the same two ticks is a cross-fade of the icons on them
  if let Some(first) = frames.first() {
    let fades = frames
      .iter()
      .all(|frame| frame.blend > 0.0 && frame.start == first.start && frame.end == first.end);

    if fades {
      let mut icon = paint(first.start)?;
      mix(&mut icon, &paint(first.end)?, first.blend);
      return Ok(icon);
    }
  }

  paint(tick)
}
