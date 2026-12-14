use std::f64::consts::PI;

use image::{Rgba, RgbaImage};

use crate::canvas::channel;

pub(crate) const GLINT: &str = "misc/enchanted_glint_item";
pub(crate) const LEGACY_GLINT: &str = "misc/enchanted_item_glint";

pub(crate) const MS_PER_TICK: f64 = 50.0;

pub(crate) fn texture_id(legacy: bool) -> &'static str {
  if legacy {
    LEGACY_GLINT
  } else {
    GLINT
  }
}

const TINT: [f64; 3] = [0.75; 3];
const LEGACY_TINT: [f64; 3] = [128.0 / 255.0, 64.0 / 255.0, 204.0 / 255.0];

struct Pass {
  angle: f64,
  scroll_u: f64,
  scroll_v: f64,
}

pub(crate) struct Glint {
  /// The game blends the glint as src² + dst.
  squared: RgbaImage,
  legacy: bool,
}

impl Glint {
  pub(crate) fn new(texture: &RgbaImage, legacy: bool) -> Self {
    let tint = if legacy { LEGACY_TINT } else { TINT };

    let squared = RgbaImage::from_fn(texture.width(), texture.height(), |x, y| {
      let texel = texture.get_pixel(x, y);
      let [red, green, blue] = [0, 1, 2].map(|i| {
        let strength = f64::from(texel[i]) / 255.0 * tint[i];
        channel(strength * strength * 255.0)
      });

      Rgba([red, green, blue, u8::MAX])
    });

    Self { squared, legacy }
  }

  fn passes(&self, tick: u32) -> Vec<Pass> {
    let ms = f64::from(tick) * MS_PER_TICK;

    if self.legacy {
      return vec![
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
    }

    let time = ms * 0.5 * 8.0;

    vec![Pass {
      angle: PI / 18.0,
      scroll_u: -(time % 110_000.0) / 110_000.0,
      scroll_v: (time % 30_000.0) / 30_000.0,
    }]
  }

  pub(crate) fn draw(&self, icon: &mut RgbaImage, tick: u32) {
    let (width, height) = icon.dimensions();
    let (glint_width, glint_height) = self.squared.dimensions();

    if glint_width == 0 || glint_height == 0 {
      return;
    }

    let wrap = |coordinate: f64, size: u32| {
      let texel = ((coordinate - coordinate.floor()) * f64::from(size)).floor() as u32;
      texel.min(size - 1)
    };

    for Pass {
      angle,
      scroll_u,
      scroll_v,
    } in self.passes(tick)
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
        let texel = self
          .squared
          .get_pixel(wrap(glint_u, glint_width), wrap(glint_v, glint_height));

        for channel in 0..3 {
          pixel[channel] = pixel[channel].saturating_add(texel[channel]);
        }
      }
    }
  }
}
