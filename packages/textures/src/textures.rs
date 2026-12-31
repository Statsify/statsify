use image::{imageops, RgbaImage};
use serde_json::Value;

use crate::canvas::decode_png;
use crate::pack::asset_path;
use crate::{Error, PackStack, Result};

/// Where items take their textures from: packs, or an atlas.
pub(crate) trait Source {
  fn texture(&self, id: &str) -> Result<RgbaImage>;
}

impl Source for PackStack {
  fn texture(&self, id: &str) -> Result<RgbaImage> {
    let path = asset_path(id, "textures", ".png");
    let (file, mcmeta) = self
      .with_mcmeta(&path)?
      .ok_or_else(|| Error::MissingTexture(path.clone()))?;

    let image = decode_png(file).map_err(|_| Error::InvalidPng(path))?;

    let Some(animation) = mcmeta.as_ref().and_then(|meta| meta.get("animation")) else {
      return Ok(image);
    };

    // An animation's square frames run down its image, in order unless it lists them
    let side = image.width();
    let top = first_frame(animation) * side;

    Ok(imageops::crop_imm(&image, 0, top, side, side).to_image())
  }
}

fn first_frame(animation: &Value) -> u32 {
  let frame = animation.pointer("/frames/0");
  let index = frame.and_then(|frame| frame.get("index").unwrap_or(frame).as_u64());

  index.unwrap_or(0) as u32
}
