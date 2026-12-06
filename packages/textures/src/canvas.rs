//! Pixel operations that round as a 2D canvas does.

use image::{ImageFormat, Rgba, RgbaImage};

/// Stores a channel value as a canvas' pixel array does: clamped, rounded half to even.
pub(crate) fn channel(value: f64) -> u8 {
  value.clamp(0.0, 255.0).round_ties_even() as u8
}

/// Decodes a PNG as a canvas holds it, premultiplied in 8 bits, so faint texels lose their color.
pub(crate) fn decode_png(file: &[u8]) -> image::ImageResult<RgbaImage> {
  let mut image = image::load_from_memory_with_format(file, ImageFormat::Png)?.into_rgba8();

  for pixel in image.pixels_mut() {
    let alpha = u32::from(pixel[3]);

    if alpha == 0 {
      *pixel = Rgba([0; 4]);
    } else if alpha < 255 {
      for value in &mut pixel.0[..3] {
        let premultiplied = (u32::from(*value) * alpha + 127) / 255;
        *value = channel(f64::from(premultiplied * 255) / f64::from(alpha));
      }
    }
  }

  Ok(image)
}

/// The part of an image inside a rectangle, transparent where the rectangle leaves the image.
pub(crate) fn crop(image: &RgbaImage, x: i64, y: i64, width: u32, height: u32) -> RgbaImage {
  RgbaImage::from_fn(width, height, |column, row| {
    let source = (x + i64::from(column), y + i64::from(row));

    match (u32::try_from(source.0), u32::try_from(source.1)) {
      (Ok(x), Ok(y)) => image.get_pixel_checked(x, y).copied(),
      _ => None,
    }
    .unwrap_or(Rgba([0; 4]))
  })
}

pub(crate) fn tinted(image: &RgbaImage, color: u32) -> RgbaImage {
  let tint = [color >> 16 & 0xff, color >> 8 & 0xff, color & 0xff].map(f64::from);
  let mut out = image.clone();

  for pixel in out.pixels_mut() {
    for (value, tint) in pixel.0.iter_mut().zip(tint) {
      *value = channel(f64::from(*value) * tint / 255.0);
    }
  }

  out
}

/// Blends one image toward another, every channel alike.
pub(crate) fn mix(from: &mut RgbaImage, to: &RgbaImage, amount: f64) {
  for (value, next) in from.iter_mut().zip(to.iter()) {
    *value = channel(f64::from(*value) * (1.0 - amount) + f64::from(*next) * amount);
  }
}

/// Draws an image over the canvas, stretched to cover it with nearest-neighbor sampling.
pub(crate) fn draw_over(canvas: &mut RgbaImage, sprite: &RgbaImage) {
  let (width, height) = canvas.dimensions();

  if sprite.width() == 0 || sprite.height() == 0 {
    return;
  }

  let source = |at: u32, size: u32, from: u32| {
    ((f64::from(at) + 0.5) * f64::from(from) / f64::from(size)).floor() as u32
  };

  for y in 0..height {
    let row = source(y, height, sprite.height());

    for x in 0..width {
      let above = sprite.get_pixel(source(x, width, sprite.width()), row);
      let below = canvas.get_pixel_mut(x, y);
      *below = over(*above, *below);
    }
  }
}

fn over(above: Rgba<u8>, below: Rgba<u8>) -> Rgba<u8> {
  match (above[3], below[3]) {
    (u8::MAX, _) | (_, 0) if above[3] > 0 => return above,
    (0, _) => return below,
    _ => {}
  }

  let top = f64::from(above[3]) / 255.0;
  let bottom = f64::from(below[3]) / 255.0 * (1.0 - top);
  let alpha = top + bottom;

  let [red, green, blue] =
    [0, 1, 2].map(|i| channel((f64::from(above[i]) * top + f64::from(below[i]) * bottom) / alpha));

  Rgba([red, green, blue, channel(alpha * 255.0)])
}
