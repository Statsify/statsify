use std::collections::HashMap;

use image::RgbaImage;
use once_cell::sync::OnceCell;

use crate::canvas::{draw_over, tinted};
use crate::glint::{Glint, GLINT};
use crate::items::{resolve, Layer};
use crate::raster::{rasterize, ICON_SIZE};
use crate::special;
use crate::textures::Source;
use crate::{ItemStack, PackStack, Result};

pub type Skins = HashMap<String, Vec<u8>>;

pub struct ItemRenderer {
  stack: PackStack,
  glint: OnceCell<Glint>,
}

impl ItemRenderer {
  pub fn new(stack: PackStack) -> Self {
    Self {
      stack,
      glint: OnceCell::new(),
    }
  }

  pub(crate) fn stack(&self) -> &PackStack {
    &self.stack
  }

  pub fn render(&self, item: &ItemStack, scale: u32, skins: &Skins) -> Result<RgbaImage> {
    let layers = resolve(&self.stack, item)?;
    let mut icon = draw(&self.stack, &layers, item, scale, skins)?;

    if item.enchanted == Some(true) {
      self.glint()?.draw(&mut icon, 0);
    }

    Ok(icon)
  }

  fn glint(&self) -> Result<&Glint> {
    self
      .glint
      .get_or_try_init(|| Ok(Glint::new(self.stack.texture(GLINT)?)))
  }
}

/// Draws an item's layers, without its glint.
pub(crate) fn draw(
  source: &impl Source,
  layers: &[Layer],
  item: &ItemStack,
  scale: u32,
  skins: &Skins,
) -> Result<RgbaImage> {
  let mut icon = RgbaImage::new(ICON_SIZE * scale, ICON_SIZE * scale);

  for layer in layers {
    draw_layer(source, &mut icon, layer, item, scale, skins)?;
  }

  Ok(icon)
}

fn draw_layer(
  source: &impl Source,
  icon: &mut RgbaImage,
  layer: &Layer,
  item: &ItemStack,
  scale: u32,
  skins: &Skins,
) -> Result<()> {
  let model = &layer.model;

  if let Some(special) = &layer.special {
    for pass in special::passes(source, special, item, skins)? {
      let drawn = rasterize(
        &pass.quads,
        &pass.textures,
        &pass.tints,
        model.gui,
        model.gui_light,
        scale,
      );

      draw_over(icon, &drawn);
    }

    return Ok(());
  }

  let mut textures = Vec::new();
  let mut colors = Vec::new();

  for id in &model.textures {
    textures.push(source.texture(id)?);
  }

  for tint in &layer.tints {
    colors.push(tint.color(source, item)?);
  }

  if !model.generated {
    let drawn = rasterize(
      &model.quads,
      &textures,
      &colors,
      model.gui,
      model.gui_light,
      scale,
    );

    draw_over(icon, &drawn);
    return Ok(());
  }

  for (index, texture) in textures.iter().enumerate() {
    match colors.get(index) {
      Some(&color) => draw_over(icon, &tinted(texture, color)),
      None => draw_over(icon, texture),
    }
  }

  Ok(())
}
