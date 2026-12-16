use image::RgbaImage;
use statsify_minecraft_models::{Animation, Version};

use crate::canvas::{crop, decode_png, mix};
use crate::pack::{asset_path, png_size};
use crate::{Error, PackStack, Result};

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Frame {
  pub index: f64,
  pub next: f64,
  pub blend: f64,
  pub start: f64,
  pub end: f64,
}

fn invalid(path: &str, reason: &str) -> Error {
  Error::InvalidAnimation {
    path: path.to_string(),
    reason: reason.to_string(),
  }
}

fn animation(stack: &PackStack, path: &str) -> Result<Option<Animation>> {
  let Some(meta) = stack.mcmeta(path)? else {
    return Ok(None);
  };

  Animation::read(&meta, Version::Modern).map_err(|reason| invalid(path, &reason))
}

/// Frames are square unless the animation gives their size.
fn frame_size(width: f64, height: f64, animation: &Animation) -> (f64, f64) {
  let (frame_width, frame_height) = (
    animation.width.map(f64::from),
    animation.height.map(f64::from),
  );

  (
    frame_width.unwrap_or(match frame_height {
      Some(_) => width,
      None => width.min(height),
    }),
    frame_height.unwrap_or(match frame_width {
      Some(_) => height,
      None => width.min(height),
    }),
  )
}

fn strip_frames(width: f64, height: f64, animation: &Animation) -> u32 {
  let (frame_width, frame_height) = frame_size(width, height, animation);
  ((width / frame_width).floor() * (height / frame_height).floor()) as u32
}

fn frame_at(width: f64, height: f64, animation: &Animation, tick: f64) -> Option<Frame> {
  let shown = |index: f64, next: f64, time: f64, elapsed: f64| Frame {
    index,
    next,
    blend: if animation.interpolate {
      elapsed / time
    } else {
      0.0
    },
    start: tick - elapsed,
    end: tick - elapsed + time,
  };

  let still = |index: f64| Frame {
    index,
    next: index,
    blend: 0.0,
    start: tick,
    end: tick,
  };

  let Some(frames) = &animation.frames else {
    let count = strip_frames(width, height, animation);
    if count == 0 {
      return None;
    }

    let count = f64::from(count);
    let time = f64::from(animation.frametime);
    let remaining = tick % (count * time);
    let position = (remaining / time).floor();

    return Some(if time > 0.0 && position < count {
      let next = (position + 1.0) % count;
      shown(position, next, time, remaining - position * time)
    } else {
      still(0.0)
    });
  };

  let length: f64 = frames.iter().map(|&(_, time)| f64::from(time)).sum();
  let mut remaining = tick % length;

  for (position, &(index, time)) in frames.iter().enumerate() {
    let time = f64::from(time);

    if remaining < time {
      let (next, _) = frames[(position + 1) % frames.len()];
      return Some(shown(f64::from(index), f64::from(next), time, remaining));
    }

    remaining -= time;
  }

  frames.first().map(|&(index, _)| still(f64::from(index)))
}

/// Whether a texture shows more than one frame.
pub(crate) fn animates(stack: &PackStack, id: &str) -> Result<bool> {
  let path = asset_path(id, "textures", ".png");

  let (Some(animation), Some(file)) = (animation(stack, &path)?, stack.get(&path)) else {
    return Ok(false);
  };

  if let Some(frames) = &animation.frames {
    return Ok(frames.windows(2).any(|pair| pair[0].0 != pair[1].0));
  }

  let (width, height) = png_size(file, &path)?;
  Ok(strip_frames(f64::from(width), f64::from(height), &animation) > 1)
}

pub(crate) struct Texture {
  image: RgbaImage,
  animation: Option<Animation>,
}

impl From<RgbaImage> for Texture {
  fn from(image: RgbaImage) -> Self {
    Self {
      image,
      animation: None,
    }
  }
}

impl Texture {
  pub(crate) fn load(stack: &PackStack, id: &str) -> Result<Self> {
    let path = asset_path(id, "textures", ".png");
    let file = stack
      .get(&path)
      .ok_or_else(|| Error::MissingTexture(path.clone()))?;

    let texture = Self {
      image: decode_png(file)?,
      animation: animation(stack, &path)?,
    };

    if let Some(animation) = &texture.animation {
      let (width, height) = texture.image.dimensions();
      let (frame_width, frame_height) = frame_size(f64::from(width), f64::from(height), animation);

      if frame_width < 1.0 || frame_height < 1.0 || texture.frame(0.0).is_none() {
        return Err(invalid(&path, "it has no frames"));
      }
    }

    Ok(texture)
  }

  /// The frame shown at a tick, or none for a texture that doesn't animate.
  pub(crate) fn frame(&self, tick: f64) -> Option<Frame> {
    let (width, height) = self.image.dimensions();
    frame_at(
      f64::from(width),
      f64::from(height),
      self.animation.as_ref()?,
      tick,
    )
  }

  pub(crate) fn at(&self, tick: f64) -> RgbaImage {
    let (Some(animation), Some(frame)) = (&self.animation, self.frame(tick)) else {
      return self.image.clone();
    };

    let (width, height) = (
      f64::from(self.image.width()),
      f64::from(self.image.height()),
    );
    let (frame_width, frame_height) = frame_size(width, height, animation);
    let columns = (width / frame_width).floor();

    let read = |index: f64| {
      crop(
        &self.image,
        ((index % columns) * frame_width) as i64,
        ((index / columns).floor() * frame_height) as i64,
        frame_width as u32,
        frame_height as u32,
      )
    };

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
  Ok(source.texture(id)?.at(0.0))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn finds_the_frame_at_a_tick() {
    let strip = Animation {
      width: None,
      height: None,
      interpolate: true,
      frametime: 2,
      frames: Some(vec![(2, 4), (0, 2)]),
    };

    let at = |tick: f64| frame_at(16.0, 48.0, &strip, tick).unwrap();

    assert_eq!(
      at(9.0),
      Frame {
        index: 2.0,
        next: 0.0,
        blend: 0.75,
        start: 6.0,
        end: 10.0,
      }
    );
    assert_eq!(
      (at(5.0).index, at(5.0).next, at(5.0).blend),
      (0.0, 2.0, 0.5)
    );

    let listed = Animation {
      frames: None,
      interpolate: false,
      ..strip
    };
    let frame = frame_at(16.0, 48.0, &listed, 9.0).unwrap();
    assert_eq!((frame.index, frame.blend, frame.start), (1.0, 0.0, 8.0));
  }
}
