//! The enchantment glint: its texture squared, then added to the icon, scrolled and turned as
//! 26.3 or 1.8 moves it.

use std::f64::consts::PI;

use image::{Rgba, RgbaImage};

use crate::canvas::channel;
use crate::textures::Source;
use crate::Result;

pub(crate) const GLINT: &str = "misc/enchanted_glint_item";
pub(crate) const LEGACY_GLINT: &str = "misc/enchanted_item_glint";

pub(crate) const MS_PER_TICK: f64 = 50.0;

pub(crate) fn texture_id(legacy_glint: bool) -> &'static str {
  if legacy_glint {
    LEGACY_GLINT
  } else {
    GLINT
  }
}

struct Pass {
  angle: f64,
  scroll_u: f64,
  scroll_v: f64,
}

fn modern(tick: f64) -> (Vec<Pass>, [f64; 3]) {
  let time = tick * MS_PER_TICK * 0.5 * 8.0;

  let pass = Pass {
    angle: PI / 18.0,
    scroll_u: -(time % 110_000.0) / 110_000.0,
    scroll_v: (time % 30_000.0) / 30_000.0,
  };

  (vec![pass], [0.75; 3])
}

fn legacy(tick: f64) -> (Vec<Pass>, [f64; 3]) {
  let ms = tick * MS_PER_TICK;

  let passes = vec![
    Pass {
      angle: -5.0 * PI / 18.0,
      scroll_u: (ms % 3000.0) / 3000.0,
      scroll_v: 0.0,
    },
    Pass {
      angle: PI / 18.0,
      scroll_u: -(ms % 4873.0) / 4873.0,
      scroll_v: 0.0,
    },
  ];

  (passes, [128.0 / 255.0, 64.0 / 255.0, 204.0 / 255.0])
}

/// Squared, so adding it matches the game's src² + dst blending.
fn squared(texture: &RgbaImage, tint: [f64; 3]) -> RgbaImage {
  RgbaImage::from_fn(texture.width(), texture.height(), |x, y| {
    let texel = texture.get_pixel(x, y);
    let [red, green, blue] = [0, 1, 2].map(|i| {
      let strength = f64::from(texel[i]) / 255.0 * tint[i];
      channel(strength * strength * 255.0)
    });

    Rgba([red, green, blue, u8::MAX])
  })
}

/// Adds the glint to every pixel of the icon that isn't fully transparent.
pub(crate) fn draw(
  icon: &mut RgbaImage,
  source: &impl Source,
  legacy_glint: bool,
  tick: f64,
) -> Result<()> {
  let (passes, tint) = if legacy_glint {
    legacy(tick)
  } else {
    modern(tick)
  };

  let glint = squared(&source.texture(texture_id(legacy_glint), 0.0)?, tint);
  let (width, height) = icon.dimensions();
  let (glint_width, glint_height) = glint.dimensions();

  if glint_width == 0 || glint_height == 0 {
    return Ok(());
  }

  let wrap = |coordinate: f64, size: u32| {
    let texel = ((coordinate - coordinate.floor()) * f64::from(size)).floor() as u32;
    texel.min(size - 1)
  };

  for Pass {
    angle,
    scroll_u,
    scroll_v,
  } in passes
  {
    let (sin, cos) = angle.sin_cos();

    for (x, y, pixel) in icon.enumerate_pixels_mut() {
      if pixel[3] == 0 {
        continue;
      }

      let u = (f64::from(x) + 0.5) / f64::from(width) / 8.0;
      let v = (f64::from(y) + 0.5) / f64::from(height) / 8.0;
      let glint_u = u * cos - v * sin + scroll_u;
      let glint_v = u * sin + v * cos + scroll_v;
      let texel = glint.get_pixel(wrap(glint_u, glint_width), wrap(glint_v, glint_height));

      for channel in 0..3 {
        pixel[channel] = pixel[channel].saturating_add(texel[channel]);
      }
    }
  }

  Ok(())
}
