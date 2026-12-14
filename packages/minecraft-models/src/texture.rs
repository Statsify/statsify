use std::io::Cursor;

use image::codecs::png::PngDecoder;
use image::{DynamicImage, ImageDecoder};
use serde_json::Value;

use crate::{Error, Pack};

/// The highest alpha 1.8's item alpha test at 0.1 hides.
pub const ALPHA_CUTOFF: u8 = 25;

const MAX_TEXTURE_PIXELS: u64 = 4096 * 4096;

pub struct Texture {
  pub width: u32,
  pub height: u32,
  /// RGBA8, row by row from the top.
  pub rgba: Vec<u8>,
  /// Whether some texel passes the alpha test without being opaque.
  pub translucent: bool,
}

/// Decodes a texture, cutting an animated strip to the frame it holds longest at once, the first of
/// equal holds.
pub fn load_texture(pack: &Pack, name: &str) -> Result<Texture, Error> {
  let bytes = pack
    .textures
    .get(name)
    .ok_or_else(|| Error::MissingTexture(name.to_string()))?;

  let decoder = PngDecoder::new(Cursor::new(bytes))?;
  let (width, mut height) = decoder.dimensions();

  if u64::from(width) * u64::from(height) > MAX_TEXTURE_PIXELS {
    return Err(Error::TextureTooLarge(name.to_string()));
  }

  let mut rgba = DynamicImage::from_decoder(decoder)?.into_rgba8().into_raw();

  if let Some(mcmeta) = pack.mcmeta.get(name) {
    let shown =
      animation_frame(mcmeta, height / width).map_err(|reason| Error::InvalidAnimation {
        name: name.to_string(),
        reason,
      })?;

    // 1.8 cuts strips into squares as wide as the image and ignores the metadata's width and height
    if let Some(frame) = shown {
      let frame_bytes = width as usize * width as usize * 4;
      rgba = rgba[frame * frame_bytes..][..frame_bytes].to_vec();
      height = width;
    }
  }

  let translucent = rgba
    .as_chunks::<4>()
    .0
    .iter()
    .any(|&[.., alpha]| alpha > ALPHA_CUTOFF && alpha < u8::MAX);

  Ok(Texture {
    width,
    height,
    rgba,
    translucent,
  })
}

/// The strip frame to draw, or None when the metadata has no animation section.
fn animation_frame(mcmeta: &str, frame_count: u32) -> Result<Option<usize>, String> {
  let root = crate::parse_json(mcmeta)?;

  let Some(animation) = root.get("animation") else {
    return Ok(None);
  };

  if !animation.is_object() {
    return Err("animation is not an object".to_string());
  }

  let frametime = match animation.get("frametime") {
    None => 1,
    Some(value) => duration(value).ok_or("frametime is not a number from 1 to 2147483647")?,
  };

  let listed: &[Value] = match animation.get("frames") {
    None => &[][..],
    Some(frames) => frames.as_array().ok_or("frames is not an array")?,
  };

  let mut frames = Vec::new();

  for frame in listed {
    let entry = match frame {
      Value::Object(_) => {
        let index = frame
          .get("index")
          .and_then(whole)
          .ok_or("frame index is missing or invalid")?;

        let time = match frame.get("time") {
          None => frametime,
          Some(time) => duration(time).ok_or("frame time is not a number from 1 to 2147483647")?,
        };

        (index, time)
      }
      // 1.8 skips a frame that isn't an object, number, string or bool
      Value::Null | Value::Array(_) => continue,
      _ => (
        whole(frame).ok_or("frame is negative or not a number")?,
        frametime,
      ),
    };

    match frames.last_mut() {
      Some((index, time)) if *index == entry.0 => *time += entry.1,
      _ => frames.push(entry),
    }
  }

  if let Some((index, _)) = frames
    .iter()
    .find(|(index, _)| *index >= u64::from(frame_count))
  {
    return Err(format!(
      "frame {index} is outside the {frame_count}-frame strip"
    ));
  }

  // Reversed, since max_by_key keeps the last of equal holds
  let resting = frames.iter().rev().max_by_key(|(_, time)| time);

  match resting {
    Some((index, _)) => Ok(Some(*index as usize)),
    // With none listed, every frame of the strip holds for frametime and the first rests
    None if frame_count > 0 => Ok(Some(0)),
    None => Err("the strip has no frames".to_string()),
  }
}

// 1.8 drops a fraction from these numbers: a frametime of 1.5 is 1
fn whole(value: &Value) -> Option<u64> {
  let number = value.as_f64()?.trunc();
  (number >= 0.0).then_some(number as u64)
}

// 1.8 takes frame times from 1 to i32::MAX
fn duration(value: &Value) -> Option<u64> {
  whole(value).filter(|ticks| (1..=i32::MAX as u64).contains(ticks))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn rests_on_the_longest_held_frame_like_1_8() {
    let cases = [
      (r#"{ "texture": { "blur": true } }"#, None),
      (r#"{ "animation": {} }"#, Some(0)),
      (r#"{ "animation": { "frametime": 2147483647 } }"#, Some(0)),
      (
        r#"{ "animation": { "frametime": 2, "frames": [1, { "index": 2, "time": 3 }, 0] } }"#,
        Some(2),
      ),
      (
        r#"{ "animation": { "frames": [0, { "index": 2, "time": 5 }, { "index": 1, "time": 5 }] } }"#,
        Some(2),
      ),
      (r#"{ "animation": { "frames": [1, 0, 0] } }"#, Some(0)),
      // Fractions are dropped, and empty slots, nulls and arrays skipped
      (
        r#"{ "animation": { "frametime": 1.5, "frames": [3,, null, [0], { "index": 2.9, "time": 2.2 }] } }"#,
        Some(2),
      ),
    ];

    for (mcmeta, frame) in cases {
      assert_eq!(animation_frame(mcmeta, 4), Ok(frame), "{mcmeta}");
    }

    for invalid in [
      r#"{ "animation": { "frames": [4] } }"#,
      r#"{ "animation": { "frametime": 0.5 } }"#,
      r#"{ "animation": { "frames": [{ "index": 0, "time": 2147483648 }] } }"#,
      r#"{ "animation": { "frames": [0, "1"] } }"#,
      r#"{ "animation": [] }"#,
    ] {
      assert!(animation_frame(invalid, 4).is_err(), "{invalid}");
    }

    assert!(animation_frame(r#"{ "animation": {} }"#, 0).is_err());
  }
}
