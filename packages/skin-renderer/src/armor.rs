use image::{imageops, RgbaImage};
#[cfg(not(target_arch = "wasm32"))]
use napi::bindgen_prelude::Uint8Array;
#[cfg(not(target_arch = "wasm32"))]
use napi_derive::napi;

use crate::error::Result;
use crate::model::Part;
use crate::skin_loader::load_skin_from_memory;

#[cfg(not(target_arch = "wasm32"))]
type Bytes = Uint8Array;
#[cfg(target_arch = "wasm32")]
type Bytes = Vec<u8>;

#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
pub struct ArmorPiece {
  /// Texture (PNG) in the armor layout: `layer_1` for helmets, chestplates and boots,
  /// `layer_2` for leggings.
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "Uint8Array"))]
  pub texture: Bytes,
  pub enchanted: bool,
  /// Draws the helmet's texture, a skin or mob texture, as a worn skull or player head
  /// instead of an armor layer.
  pub skull: Option<bool>,
  /// Dye color (`0xRRGGBB`) multiplied into `texture`, as on leather.
  pub color: Option<u32>,
  /// Texture (PNG) drawn undyed over the dyed `texture`, as on leather.
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "Uint8Array"))]
  pub overlay: Option<Bytes>,
}

impl ArmorPiece {
  pub fn is_skull(&self) -> bool {
    self.skull.unwrap_or(false)
  }

  pub fn load_texture(&self) -> Result<RgbaImage> {
    if self.is_skull() {
      return load_skin_from_memory(&self.texture);
    }

    let mut texture = image::load_from_memory(&self.texture)?.into_rgba8();

    if let Some(color) = self.color {
      let [_, red, green, blue] = color.to_be_bytes();

      for pixel in texture.pixels_mut() {
        for (channel, dye) in pixel.0.iter_mut().zip([red, green, blue]) {
          *channel = (u16::from(*channel) * u16::from(dye) / 255) as u8;
        }
      }
    }

    if let Some(overlay) = &self.overlay {
      imageops::overlay(&mut texture, &image::load_from_memory(overlay)?, 0, 0);
    }

    Ok(texture)
  }
}

#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
#[derive(Default)]
pub struct Armor {
  pub helmet: Option<ArmorPiece>,
  pub chestplate: Option<ArmorPiece>,
  pub leggings: Option<ArmorPiece>,
  pub boots: Option<ArmorPiece>,
}

#[derive(Clone, Copy)]
pub enum ArmorLayer {
  Outer,
  Inner,
}

impl ArmorLayer {
  pub fn inflation(self) -> f32 {
    match self {
      ArmorLayer::Outer => 1.0,
      ArmorLayer::Inner => 0.55,
    }
  }
}

impl Armor {
  pub fn flattens(&self, part: Part) -> bool {
    self.pieces().any(|(piece, layer, parts)| {
      (matches!(layer, ArmorLayer::Inner) || piece.is_skull()) && parts.contains(&part)
    })
  }

  pub fn pieces(&self) -> impl Iterator<Item = (&ArmorPiece, ArmorLayer, &'static [Part])> {
    [
      (&self.helmet, ArmorLayer::Outer, &[Part::Head][..]),
      (
        &self.chestplate,
        ArmorLayer::Outer,
        &[Part::Body, Part::RightArm, Part::LeftArm],
      ),
      (
        &self.leggings,
        ArmorLayer::Inner,
        &[Part::Body, Part::RightLeg, Part::LeftLeg],
      ),
      (
        &self.boots,
        ArmorLayer::Outer,
        &[Part::RightLeg, Part::LeftLeg],
      ),
    ]
    .into_iter()
    .filter_map(|(piece, layer, parts)| piece.as_ref().map(|piece| (piece, layer, parts)))
  }
}
