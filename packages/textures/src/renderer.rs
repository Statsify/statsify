use std::collections::HashMap;

use image::RgbaImage;
use once_cell::sync::OnceCell;

use crate::canvas::{draw_over, mix, tinted};
use crate::glint::{self, Glint, GLINT, LEGACY_GLINT};
use crate::items::{resolve, Layer, Model};
use crate::pack::asset_path;
use crate::raster::{rasterize, Quad};
use crate::special::{self, Pass};
use crate::textures::{self, texture, Frame, Source, Texture};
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

    let pack = stack.find_pack(&[&legacy, &modern]);

    Self {
      legacy_glint: pack.is_some_and(|pack| pack.has(&legacy)),
      stack,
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
  tick: u32,
  skins: &Skins,
) -> Result<RgbaImage> {
  let tick = u64::from(tick);

  let layers = layers
    .iter()
    .map(|layer| LoadedLayer::new(source, layer, item, skins))
    .collect::<Result<Vec<_>>>()?;

  let paint = |tick: u64| {
    let mut canvas = RgbaImage::new(SIZE * scale, SIZE * scale);

    for layer in &layers {
      layer.draw(&mut canvas, scale, tick);
    }

    canvas
  };

  let Some(fade) = shared_fade(&layers, tick) else {
    return Ok(paint(tick));
  };

  let mut icon = paint(fade.start);
  mix(&mut icon, &paint(fade.end), fade.blend);

  Ok(icon)
}

/// A layer with everything its drawing reads.
struct LoadedLayer<'a> {
  model: &'a Model,
  textures: Vec<Texture>,
  colors: Vec<u32>,
  /// What a special layer draws instead of its model.
  passes: Option<Vec<Pass>>,
}

impl<'a> LoadedLayer<'a> {
  fn new(source: &impl Source, layer: &'a Layer, item: &ItemStack, skins: &Skins) -> Result<Self> {
    let mut textures = Vec::new();
    let mut colors = Vec::new();

    for id in layer.texture_ids() {
      textures.push(source.texture(id)?);
    }

    for tint in &layer.tints {
      colors.push(tint.color(source, item)?);
    }

    let passes = match &layer.special {
      Some(special) => Some(special::passes(source, special, item, skins)?),
      None => None,
    };

    Ok(Self {
      model: &layer.model,
      textures,
      colors,
      passes,
    })
  }

  fn draw(&self, canvas: &mut RgbaImage, scale: u32, tick: u64) {
    let model = self.model;
    let draw_quads = |quads: &[Quad], textures: &[RgbaImage], tints: &[u32]| {
      let gui = model.gui.as_ref();
      rasterize(quads, textures, tints, gui, model.gui_light, scale)
    };

    if let Some(passes) = &self.passes {
      for pass in passes {
        draw_over(
          canvas,
          &draw_quads(&pass.quads, &pass.textures, &pass.tints),
        );
      }

      return;
    }

    let frames: Vec<_> = self
      .textures
      .iter()
      .map(|texture| texture.at(tick))
      .collect();

    if !model.generated {
      draw_over(canvas, &draw_quads(&model.quads, &frames, &self.colors));
      return;
    }

    for (index, frame) in frames.iter().enumerate() {
      match self.colors.get(index) {
        Some(&color) => draw_over(canvas, &tinted(frame, color)),
        None => draw_over(canvas, frame),
      }
    }
  }
}

/// The frame every animated texture is fading from, when they all fade between the same two ticks.
/// The whole icon can then fade at once.
fn shared_fade(layers: &[LoadedLayer], tick: u64) -> Option<Frame> {
  let textures = layers.iter().flat_map(|layer| &layer.textures);
  let mut frames = textures.filter_map(|texture| texture.frame(tick));
  let first = frames.next()?;

  let is_shared = first.blend > 0.0
    && frames
      .all(|frame| frame.blend > 0.0 && frame.start == first.start && frame.end == first.end);

  is_shared.then_some(first)
}
