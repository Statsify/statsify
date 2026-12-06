use std::collections::HashMap;

use image::RgbaImage;

use crate::canvas::{draw_over, mix, tinted};
use crate::glint::{self, GLINT, LEGACY_GLINT};
use crate::items::{resolve, Layer};
use crate::raster::{rasterize, Quad};
use crate::special::{self, Pass};
use crate::textures::{frame, Source};
use crate::tint::TintSource;
use crate::{asset_path, ItemStack, PackStack, Result};

/// Skin PNGs by the URL items give them under.
pub type Skins = HashMap<String, Vec<u8>>;

const SIZE: u32 = 16;

pub struct ItemRenderer {
  stack: PackStack,
  legacy_glint: bool,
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
    }
  }

  pub fn stack(&self) -> &PackStack {
    &self.stack
  }

  pub fn legacy_glint(&self) -> bool {
    self.legacy_glint
  }

  pub fn animates(&self, item: &ItemStack) -> Result<bool> {
    if item.enchanted == Some(true) {
      return Ok(true);
    }

    for layer in resolve(&self.stack, item)? {
      for id in layer.texture_ids() {
        if frame(&self.stack, id, 0.0)?.is_some() {
          return Ok(true);
        }
      }
    }

    Ok(false)
  }

  /// Draws an item's icon, `16 * scale` pixels square, at a game tick. Player heads take their
  /// skin from `skins` by the item's `skin` URL.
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
      glint::draw(&mut icon, &self.stack, self.legacy_glint, tick)?;
    }

    Ok(icon)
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
  let animated: Vec<_> = layers
    .iter()
    .flat_map(Layer::texture_ids)
    .map(|id| source.frame(id, tick))
    .collect::<Result<Vec<_>>>()?
    .into_iter()
    .flatten()
    .collect();

  // Fading between the same two ticks is a cross-fade of the icons on them
  if let Some(first) = animated.first() {
    let fades = animated
      .iter()
      .all(|frame| frame.blend > 0.0 && frame.start == first.start && frame.end == first.end);

    if fades {
      let mut icon = draw(source, layers, item, scale, first.start, skins)?;
      let to = draw(source, layers, item, scale, first.end, skins)?;
      mix(&mut icon, &to, first.blend);
      return Ok(icon);
    }
  }

  let grass = layers
    .iter()
    .any(|layer| layer.tints.iter().any(TintSource::is_grass))
    .then(|| source.texture("colormap/grass", 0.0))
    .transpose()?;

  let size = SIZE * scale;
  let mut canvas = RgbaImage::new(size, size);

  for layer in layers {
    let colors = layer
      .tints
      .iter()
      .map(|tint| tint.color(item, grass.as_ref()))
      .collect::<Result<Vec<_>>>()?;

    let model = &layer.model;

    if model.generated && layer.special.is_none() {
      for (index, id) in model.layers.iter().enumerate() {
        let pixels = source.texture(id, tick)?;

        match colors.get(index) {
          Some(&color) => draw_over(&mut canvas, &tinted(&pixels, color)),
          None => draw_over(&mut canvas, &pixels),
        }
      }

      continue;
    }

    let passes = match &layer.special {
      Some(special) => special::passes(source, special, item, skins)?,
      None => vec![elements(source, layer, &colors, tick)?],
    };

    for Pass { textures, quads } in passes {
      let pixels = rasterize(
        &quads,
        &textures,
        model.gui.as_ref(),
        model.gui_light,
        scale,
      );
      draw_over(&mut canvas, &pixels);
    }
  }

  Ok(canvas)
}

fn elements(source: &impl Source, layer: &Layer, colors: &[u32], tick: f64) -> Result<Pass> {
  let ids = layer.texture_ids();

  let quads = layer
    .model
    .quads
    .iter()
    .filter_map(|quad| {
      Some(Quad {
        corners: quad.corners,
        uvs: quad.uvs,
        texture: ids.iter().position(|id| *id == quad.texture)?,
        tint: quad
          .tint_index
          .and_then(|index| colors.get(usize::try_from(index).ok()?).copied()),
        shade: quad.shade,
      })
    })
    .collect();

  let textures = ids
    .iter()
    .map(|id| source.texture(id, tick))
    .collect::<Result<_>>()?;

  Ok(Pass { textures, quads })
}
