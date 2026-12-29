use std::collections::HashMap;

use image::RgbaImage;
use once_cell::sync::OnceCell;

use crate::canvas::{draw_over, tinted};
use crate::glint::{Glint, GLINT};
use crate::items::{resolve, Layer};
use crate::raster::rasterize;
use crate::special;
use crate::textures::texture;
use crate::{ItemStack, PackStack, Result};

pub type Skins = HashMap<String, Vec<u8>>;

const SIZE: u32 = 16;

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

  pub fn render(&self, item: &ItemStack, scale: u32, skins: &Skins) -> Result<RgbaImage> {
    let mut icon = RgbaImage::new(SIZE * scale, SIZE * scale);

    for layer in resolve(&self.stack, item)? {
      draw_layer(&self.stack, &mut icon, &layer, item, scale, skins)?;
    }

    if item.enchanted == Some(true) {
      self.glint()?.draw(&mut icon);
    }

    Ok(icon)
  }

  fn glint(&self) -> Result<&Glint> {
    self
      .glint
      .get_or_try_init(|| Ok(Glint::new(texture(&self.stack, GLINT)?)))
  }
}

fn draw_layer(
  stack: &PackStack,
  icon: &mut RgbaImage,
  layer: &Layer,
  item: &ItemStack,
  scale: u32,
  skins: &Skins,
) -> Result<()> {
  let model = &layer.model;

  if let Some(special) = &layer.special {
    for pass in special::passes(stack, special, item, skins)? {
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
    textures.push(texture(stack, id)?);
  }

  for tint in &layer.tints {
    colors.push(tint.color(stack, item)?);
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
