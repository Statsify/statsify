use image::RgbaImage;
use statsify_minecraft_models::{Animation, Version};

use crate::canvas::{crop, decode_png, mix};
use crate::pack::{asset_path, png_size};
use crate::{Error, PackStack, Result};

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Frame {
  pub index: u32,
  pub next: u32,
  pub blend: f64,
  pub start: u64,
  pub end: u64,
}

/// An animated texture's frames, which its image holds left to right and then down.
struct Strip {
  frame_width: u32,
  frame_height: u32,
  columns: u32,
  interpolate: bool,
  /// Index and ticks shown.
  frames: Vec<(u32, u32)>,
}

impl Strip {
  fn read(stack: &PackStack, path: &str, (width, height): (u32, u32)) -> Result<Option<Self>> {
    let invalid = |reason: String| Error::InvalidAnimation {
      path: path.to_string(),
      reason,
    };

    let Some(meta) = stack.mcmeta(path)? else {
      return Ok(None);
    };
    let Some(animation) = Animation::read(&meta, Version::Modern).map_err(invalid)? else {
      return Ok(None);
    };

    // Frames are square unless the animation gives their size
    let (frame_width, frame_height) = match (animation.width, animation.height) {
      (None, None) => (width.min(height), width.min(height)),
      (frame_width, frame_height) => (frame_width.unwrap_or(width), frame_height.unwrap_or(height)),
    };

    let columns = width / frame_width;
    let count = columns * (height / frame_height);
    let frames = animation.frames.unwrap_or_else(|| {
      (0..count)
        .map(|index| (index, animation.frametime))
        .collect()
    });

    if count == 0 || frames.is_empty() {
      return Err(invalid("it has no frames".to_string()));
    }

    Ok(Some(Self {
      frame_width,
      frame_height,
      columns,
      interpolate: animation.interpolate,
      frames,
    }))
  }

  fn frame(&self, tick: u64) -> Frame {
    let time = |position: usize| u64::from(self.frames[position].1);
    let length: u64 = (0..self.frames.len()).map(time).sum();
    let mut elapsed = tick % length;
    let mut position = 0;

    while elapsed >= time(position) {
      elapsed -= time(position);
      position += 1;
    }

    Frame {
      index: self.frames[position].0,
      next: self.frames[(position + 1) % self.frames.len()].0,
      blend: if self.interpolate {
        elapsed as f64 / time(position) as f64
      } else {
        0.0
      },
      start: tick - elapsed,
      end: tick - elapsed + time(position),
    }
  }
}

/// Whether a texture shows more than one frame.
pub(crate) fn animates(stack: &PackStack, id: &str) -> Result<bool> {
  let path = asset_path(id, "textures", ".png");

  let Some(file) = stack.get(&path) else {
    return Ok(false);
  };

  let strip = Strip::read(stack, &path, png_size(file, &path)?)?;
  Ok(strip.is_some_and(|strip| strip.frames.windows(2).any(|pair| pair[0].0 != pair[1].0)))
}

pub(crate) struct Texture {
  image: RgbaImage,
  strip: Option<Strip>,
}

impl From<RgbaImage> for Texture {
  fn from(image: RgbaImage) -> Self {
    Self { image, strip: None }
  }
}

impl Texture {
  pub(crate) fn load(stack: &PackStack, id: &str) -> Result<Self> {
    let path = asset_path(id, "textures", ".png");
    let file = stack
      .get(&path)
      .ok_or_else(|| Error::MissingTexture(path.clone()))?;

    let image = decode_png(file).map_err(|_| Error::InvalidPng(path.clone()))?;
    let strip = Strip::read(stack, &path, image.dimensions())?;

    Ok(Self { image, strip })
  }

  /// The frame shown at a tick, or none for a texture that doesn't animate.
  pub(crate) fn frame(&self, tick: u64) -> Option<Frame> {
    self.strip.as_ref().map(|strip| strip.frame(tick))
  }

  pub(crate) fn at(&self, tick: u64) -> RgbaImage {
    let Some(strip) = &self.strip else {
      return self.image.clone();
    };

    let read = |index: u32| {
      crop(
        &self.image,
        i64::from(index % strip.columns * strip.frame_width),
        i64::from(index / strip.columns) * i64::from(strip.frame_height),
        strip.frame_width,
        strip.frame_height,
      )
    };

    let frame = strip.frame(tick);
    let mut pixels = read(frame.index);

    if frame.blend != 0.0 {
      mix(&mut pixels, &read(frame.next), frame.blend);
    }

    pixels
  }
}

/// Where items take their textures from: packs, or an atlas, whose textures don't animate.
pub(crate) trait Source {
  fn texture(&self, id: &str) -> Result<Texture>;
}

impl Source for PackStack {
  fn texture(&self, id: &str) -> Result<Texture> {
    Texture::load(self, id)
  }
}

pub(crate) fn texture(source: &impl Source, id: &str) -> Result<RgbaImage> {
  Ok(source.texture(id)?.at(0))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn finds_the_frame_at_a_tick() {
    let strip = Strip {
      frame_width: 16,
      frame_height: 16,
      columns: 1,
      interpolate: true,
      frames: vec![(2, 4), (0, 2)],
    };

    assert_eq!(
      strip.frame(9),
      Frame {
        index: 2,
        next: 0,
        blend: 0.75,
        start: 6,
        end: 10,
      }
    );

    let frame = strip.frame(5);
    assert_eq!((frame.index, frame.next, frame.blend), (0, 2, 0.5));

    let still = Strip {
      interpolate: false,
      ..strip
    };
    assert_eq!(still.frame(9).blend, 0.0);
  }
}
