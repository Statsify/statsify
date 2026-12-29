use image::{imageops, RgbaImage};
#[cfg(not(target_arch = "wasm32"))]
use napi::bindgen_prelude::Uint8Array;
#[cfg(not(target_arch = "wasm32"))]
use napi_derive::napi;

use crate::error::Result;
use crate::model::Part;
use crate::skin_loader::load_skin_from_memory;

#[cfg(target_arch = "wasm32")]
type Uint8Array = Vec<u8>;

const ARMOR_INFLATION: f32 = 1.0;
const LEGGINGS_INFLATION: f32 = 0.55;

#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
pub struct ArmorPiece {
  /// Texture (PNG) in the armor layout: `layer_1` for helmets, chestplates and boots,
  /// `layer_2` for leggings.
  pub texture: Uint8Array,
  pub enchanted: bool,
  /// Draws the helmet's texture, a skin or mob texture, as a worn skull or player head
  /// instead of an armor layer.
  pub skull: Option<bool>,
  /// Dye color (`0xRRGGBB`) multiplied into `texture`, as on leather.
  pub color: Option<u32>,
  /// Texture (PNG) drawn undyed over the dyed `texture`, as on leather.
  pub overlay: Option<Uint8Array>,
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

impl Armor {
  pub fn flattens(&self, part: Part) -> bool {
    match part {
      Part::Head => self.helmet.as_ref().is_some_and(ArmorPiece::is_skull),
      Part::Body | Part::RightLeg | Part::LeftLeg => self.leggings.is_some(),
      Part::RightArm | Part::LeftArm => false,
    }
  }

  pub fn pieces(&self) -> impl Iterator<Item = (&ArmorPiece, f32, &'static [Part])> {
    [
      (&self.helmet, ARMOR_INFLATION, &[Part::Head][..]),
      (
        &self.chestplate,
        ARMOR_INFLATION,
        &[Part::Body, Part::RightArm, Part::LeftArm],
      ),
      (
        &self.leggings,
        LEGGINGS_INFLATION,
        &[Part::Body, Part::RightLeg, Part::LeftLeg],
      ),
      (
        &self.boots,
        ARMOR_INFLATION,
        &[Part::RightLeg, Part::LeftLeg],
      ),
    ]
    .into_iter()
    .filter_map(|(piece, inflation, parts)| piece.as_ref().map(|piece| (piece, inflation, parts)))
  }
}
