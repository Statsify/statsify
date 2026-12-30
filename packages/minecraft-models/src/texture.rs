use image::{imageops, ImageFormat, RgbaImage};
use serde::Deserialize;

use crate::animation::Animation;
use crate::{Error, Pack};

#[derive(Deserialize)]
struct Mcmeta {
  animation: Option<Animation>,
}

/// Decodes a texture, cutting an animated strip to the frame it rests on.
pub fn load_texture(pack: &Pack, name: &str) -> Result<RgbaImage, Error> {
  let bytes = pack
    .textures
    .get(name)
    .ok_or_else(|| Error::MissingTexture(name.to_string()))?;

  let image = image::load_from_memory_with_format(bytes, ImageFormat::Png)?.into_rgba8();

  let Some(mcmeta) = pack.mcmeta.get(name) else {
    return Ok(image);
  };

  let invalid = |reason: String| Error::InvalidAnimation {
    name: name.to_string(),
    reason,
  };

  let mcmeta: Mcmeta = serde_json::from_str(&strip_stray_commas(mcmeta))
    .map_err(|error| invalid(error.to_string()))?;

  let Some(animation) = mcmeta.animation else {
    return Ok(image);
  };

  let width = image.width();
  let count = image.height() / width;

  match resting_frame(&animation.frames(count)) {
    Some(frame) if frame < count => {
      Ok(imageops::crop_imm(&image, 0, frame * width, width, width).to_image())
    }
    _ => Err(invalid("it rests outside its strip".to_string())),
  }
}

/// The frame held longest at once, the first of equal holds.
fn resting_frame(frames: &[(u32, u32)]) -> Option<u32> {
  frames
    .chunk_by(|(index, _), (next, _)| index == next)
    .map(|hold| (hold[0].0, hold.iter().map(|(_, ticks)| ticks).sum::<u32>()))
    .rev()
    .max_by_key(|(_, held)| *held)
    .map(|(index, _)| index)
}

/// Drops the doubled and trailing commas 1.8 lets a `.mcmeta` hold, which Hypixel's packs do.
fn strip_stray_commas(mcmeta: &str) -> String {
  let mut json: String = mcmeta.split_whitespace().collect();

  while json.contains(",,") {
    json = json.replace(",,", ",");
  }

  json.replace(",]", "]").replace(",}", "}")
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn rests_on_the_longest_held_frame() {
    for (frames, resting) in [
      (vec![(0, 1), (1, 1), (2, 1)], Some(0)),
      (vec![(1, 2), (2, 3), (0, 2)], Some(2)),
      (vec![(0, 1), (2, 5), (1, 5)], Some(2)),
      (vec![(1, 1), (0, 1), (0, 1)], Some(0)),
      (vec![], None),
    ] {
      assert_eq!(resting_frame(&frames), resting, "{frames:?}");
    }
  }

  #[test]
  fn drops_doubled_and_trailing_commas() {
    assert_eq!(
      strip_stray_commas("{ \"frames\": [0, 1,, 2,,, 3,\n ], }"),
      r#"{"frames":[0,1,2,3]}"#
    );
  }
}
