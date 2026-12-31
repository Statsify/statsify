use std::f64::consts::PI;

use image::{Rgba, RgbaImage};

use crate::canvas::channel;

pub(crate) const GLINT: &str = "misc/enchanted_glint_item";

const STRENGTH: f64 = 0.75;
const ANGLE: f64 = PI / 18.0;

pub(crate) struct Glint {
  /// The game blends the glint as src² + dst.
  squared: RgbaImage,
}

impl Glint {
  pub(crate) fn new(mut texture: RgbaImage) -> Self {
    for pixel in texture.pixels_mut() {
      let [red, green, blue] = [0, 1, 2].map(|i| {
        let strength = f64::from(pixel[i]) / 255.0 * STRENGTH;
        channel(strength * strength * 255.0)
      });

      *pixel = Rgba([red, green, blue, u8::MAX]);
    }

    Self { squared: texture }
  }

  pub(crate) fn draw(&self, icon: &mut RgbaImage) {
    let (width, height) = icon.dimensions();
    let (glint_width, glint_height) = self.squared.dimensions();
    let (sin, cos) = ANGLE.sin_cos();

    let wrap = |coordinate: f64, size: u32| {
      let texel = ((coordinate - coordinate.floor()) * f64::from(size)).floor() as u32;
      texel.min(size - 1)
    };

    for (x, y, pixel) in icon.enumerate_pixels_mut() {
      if pixel[3] == 0 {
        continue;
      }

      let u = (f64::from(x) + 0.5) / f64::from(width) / 8.0;
      let v = (f64::from(y) + 0.5) / f64::from(height) / 8.0;
      let glint_u = u * cos - v * sin;
      let glint_v = u * sin + v * cos;
      let texel = self
        .squared
        .get_pixel(wrap(glint_u, glint_width), wrap(glint_v, glint_height));

      for channel in 0..3 {
        pixel[channel] = pixel[channel].saturating_add(texel[channel]);
      }
    }
  }
}
