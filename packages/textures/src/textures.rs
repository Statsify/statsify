use image::RgbaImage;
use serde_json::Value;

use crate::canvas::{crop, decode_png, mix};
use crate::pack::png_size;
use crate::{asset_path, Error, PackStack, Result};

struct Animation {
  width: Option<f64>,
  height: Option<f64>,
  interpolate: bool,
  frametime: f64,
  /// Index and ticks shown, or every frame in order when the animation lists none.
  frames: Option<Vec<(f64, f64)>>,
}

/// The frame a texture shows at a tick, and how far it has blended into the next.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Frame {
  pub index: f64,
  pub next: f64,
  pub blend: f64,
  /// The ticks the frame starts and ends on.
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

  let Some(animation) = meta.get("animation") else {
    return Ok(None);
  };

  let number = |key: &str| animation.get(key).and_then(Value::as_f64);
  let frametime = number("frametime").unwrap_or(1.0);

  let frames = match animation.get("frames") {
    None => None,
    Some(frames) => Some(
      frames
        .as_array()
        .ok_or_else(|| invalid(path, "frames isn't an array"))?
        .iter()
        .map(|frame| match frame {
          Value::Object(frame) => {
            let index = frame.get("index").and_then(Value::as_f64);
            let time = frame.get("time").and_then(Value::as_f64);
            index.map(|index| (index, time.unwrap_or(frametime)))
          }
          frame => frame.as_f64().map(|index| (index, frametime)),
        })
        .collect::<Option<Vec<_>>>()
        .ok_or_else(|| invalid(path, "a frame has no index"))?,
    ),
  };

  Ok(Some(Animation {
    width: number("width"),
    height: number("height"),
    interpolate: animation.get("interpolate").and_then(Value::as_bool) == Some(true),
    frametime,
    frames,
  }))
}

/// Frames are square unless the animation gives their size.
fn frame_size(width: f64, height: f64, animation: &Animation) -> (f64, f64) {
  let given = |size: Option<f64>| size.filter(|size| *size != 0.0);

  (
    animation.width.unwrap_or(match given(animation.height) {
      Some(_) => width,
      None => width.min(height),
    }),
    animation.height.unwrap_or(match given(animation.width) {
      Some(_) => height,
      None => width.min(height),
    }),
  )
}

/// How many frames a texture with no listed frames holds.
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
    let time = animation.frametime;
    let remaining = tick % (count * time);
    let position = (remaining / time).floor();

    return Some(if time > 0.0 && position < count {
      let next = (position + 1.0) % count;
      shown(position, next, time, remaining - position * time)
    } else {
      still(0.0)
    });
  };

  let length: f64 = frames.iter().map(|(_, time)| time).sum();
  let mut remaining = tick % length;

  for (position, &(index, time)) in frames.iter().enumerate() {
    if remaining < time {
      let (next, _) = frames[(position + 1) % frames.len()];
      return Some(shown(index, next, time, remaining));
    }

    remaining -= time;
  }

  frames.first().map(|&(index, _)| still(index))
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

pub(crate) fn frame(stack: &PackStack, id: &str, tick: f64) -> Result<Option<Frame>> {
  let path = asset_path(id, "textures", ".png");

  let (Some(animation), Some(file)) = (animation(stack, &path)?, stack.get(&path)) else {
    return Ok(None);
  };

  let (width, height) = png_size(file, &path)?;
  let frame = frame_at(f64::from(width), f64::from(height), &animation, tick);
  frame
    .map(Some)
    .ok_or_else(|| invalid(&path, "it has no frames"))
}

/// Where items take their textures from: packs, or an atlas, whose textures don't animate.
pub(crate) trait Source {
  fn texture(&self, id: &str, tick: f64) -> Result<RgbaImage>;
  fn frame(&self, id: &str, tick: f64) -> Result<Option<Frame>>;
}

impl Source for PackStack {
  fn texture(&self, id: &str, tick: f64) -> Result<RgbaImage> {
    texture(self, id, tick)
  }

  fn frame(&self, id: &str, tick: f64) -> Result<Option<Frame>> {
    frame(self, id, tick)
  }
}

pub(crate) fn texture(stack: &PackStack, id: &str, tick: f64) -> Result<RgbaImage> {
  let path = asset_path(id, "textures", ".png");
  let file = stack
    .get(&path)
    .ok_or_else(|| Error::MissingTexture(path.clone()))?;
  let image = decode_png(file)?;

  let Some(animation) = animation(stack, &path)? else {
    return Ok(image);
  };

  let (width, height) = (f64::from(image.width()), f64::from(image.height()));
  let frame =
    frame_at(width, height, &animation, tick).ok_or_else(|| invalid(&path, "it has no frames"))?;
  let (frame_width, frame_height) = frame_size(width, height, &animation);
  let columns = (width / frame_width).floor();

  let read = |index: f64| {
    crop(
      &image,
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

  Ok(pixels)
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
      frametime: 2.0,
      frames: Some(vec![(2.0, 4.0), (0.0, 2.0)]),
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
