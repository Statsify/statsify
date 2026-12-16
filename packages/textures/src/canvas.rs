use std::ops::Range;

use image::{ImageFormat, Rgba, RgbaImage};

/// Stores a channel value as a canvas' pixel array does: clamped, rounded half to even.
pub(crate) fn channel(value: f64) -> u8 {
  value.clamp(0.0, 255.0).round_ties_even() as u8
}

/// Decodes a PNG as a canvas holds it, premultiplied in 8 bits.
pub(crate) fn decode_png(file: &[u8]) -> image::ImageResult<RgbaImage> {
  let mut image = image::load_from_memory_with_format(file, ImageFormat::Png)?.into_rgba8();
  premultiply(&mut image);
  Ok(image)
}

/// Rounds colors as a canvas stores them, premultiplied in 8 bits.
pub(crate) fn premultiply(image: &mut RgbaImage) {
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
}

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

pub(crate) fn mix(from: &mut RgbaImage, to: &RgbaImage, amount: f64) {
  for (value, next) in from.iter_mut().zip(to.iter()) {
    *value = channel(f64::from(*value) * (1.0 - amount) + f64::from(*next) * amount);
  }
}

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

/// A rectangle in pixels, which can start and end partway through one.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Rect {
  pub x: f64,
  pub y: f64,
  pub width: f64,
  pub height: f64,
}

impl Rect {
  pub fn new(x: f64, y: f64, width: impl Into<f64>, height: impl Into<f64>) -> Self {
    Self {
      x,
      y,
      width: width.into(),
      height: height.into(),
    }
  }

  pub fn scaled(self, scale: f64) -> Self {
    Self::new(
      self.x * scale,
      self.y * scale,
      self.width * scale,
      self.height * scale,
    )
  }

  fn is_whole(&self) -> bool {
    [self.x, self.y, self.width, self.height]
      .iter()
      .all(|edge| edge.fract() == 0.0)
  }
}

fn span(from: f64, to: f64, size: u32) -> Range<u32> {
  from.floor().max(0.0) as u32..to.ceil().clamp(0.0, f64::from(size)) as u32
}

/// Fills a rectangle as a 2D canvas does: each pixel takes its color at its center and blends in
/// by how much of it the rectangle covers.
pub(crate) fn paint(canvas: &mut RgbaImage, rect: Rect, color_at: impl Fn(u32, u32) -> Rgba<u8>) {
  if !rect.is_whole() {
    return paint_parts(canvas, &[rect], |_, x, y| color_at(x, y));
  }

  for y in span(rect.y, rect.y + rect.height, canvas.height()) {
    for x in span(rect.x, rect.x + rect.width, canvas.width()) {
      let below = canvas.get_pixel_mut(x, y);
      *below = over(color_at(x, y), *below);
    }
  }
}

/// Fills rectangles as one shape, without a seam where they meet.
fn paint_parts(
  canvas: &mut RgbaImage,
  parts: &[Rect],
  color_at: impl Fn(usize, u32, u32) -> Rgba<u8>,
) {
  let parts: Vec<_> = parts
    .iter()
    .map(|rect| (rect.x, rect.y, rect.x + rect.width, rect.y + rect.height))
    .filter(|&(left, top, right, bottom)| right > left && bottom > top)
    .collect();

  let bounds = parts
    .iter()
    .copied()
    .reduce(|a, b| (a.0.min(b.0), a.1.min(b.1), a.2.max(b.2), a.3.max(b.3)));

  let Some((left, top, right, bottom)) = bounds else {
    return;
  };

  let cover = |at: u32, from: f64, to: f64| {
    (to.min(f64::from(at) + 1.0) - from.max(f64::from(at))).clamp(0.0, 1.0)
  };

  for y in span(top, bottom, canvas.height()) {
    for x in span(left, right, canvas.width()) {
      let mut premultiplied = [0.0; 3];
      let mut alpha = 0.0;

      for (index, &(left, top, right, bottom)) in parts.iter().enumerate() {
        let coverage = cover(x, left, right) * cover(y, top, bottom);

        if coverage > 0.0 {
          let color = color_at(index, x, y);
          let weight = f64::from(color[3]) / 255.0 * coverage;

          for (sum, value) in premultiplied.iter_mut().zip(color.0) {
            *sum += f64::from(value) * weight;
          }

          alpha += weight;
        }
      }

      if alpha > 0.0 {
        let [red, green, blue] = premultiplied.map(|sum| channel(sum / alpha));
        let below = canvas.get_pixel_mut(x, y);
        *below = over(Rgba([red, green, blue, channel(alpha * 255.0)]), *below);
      }
    }
  }
}

/// The source texel under a target pixel's center, with image smoothing off.
fn nearest(source: Rect, target: Rect, x: u32, y: u32) -> (u32, u32) {
  let axis = |at: u32, from: f64, size: f64, source_from: f64, source_size: f64| {
    let position = source_from + (f64::from(at) + 0.5 - from) * source_size / size;
    let last = (source_from + source_size).ceil() - 1.0;
    position.floor().clamp(source_from.floor(), last) as u32
  };

  (
    axis(x, target.x, target.width, source.x, source.width),
    axis(y, target.y, target.height, source.y, source.height),
  )
}

/// Draws part of an image over a rectangle of the canvas.
pub(crate) fn draw_image(
  canvas: &mut RgbaImage,
  source: Rect,
  target: Rect,
  texel: impl Fn(u32, u32) -> Rgba<u8>,
) {
  if source.width > 0.0 && source.height > 0.0 {
    paint(canvas, target, |x, y| {
      let (column, row) = nearest(source, target, x, y);
      texel(column, row)
    });
  }
}

/// Draws parts of an image, each from a source rectangle to a target one, as one shape.
pub(crate) fn draw_images(
  canvas: &mut RgbaImage,
  parts: &[(Rect, Rect)],
  texel: impl Fn(u32, u32) -> Rgba<u8>,
) {
  let parts: Vec<_> = parts
    .iter()
    .filter(|(source, _)| source.width > 0.0 && source.height > 0.0)
    .collect();

  let targets: Vec<_> = parts.iter().map(|(_, target)| *target).collect();

  paint_parts(canvas, &targets, |index, x, y| {
    let &(source, target) = parts[index];
    let (column, row) = nearest(source, target, x, y);
    texel(column, row)
  });
}

pub(crate) fn fill_rect(canvas: &mut RgbaImage, rect: Rect, color: Rgba<u8>) {
  paint(canvas, rect, |_, _| color);
}

pub(crate) fn rgb(color: u32) -> Rgba<u8> {
  let [_, red, green, blue] = color.to_be_bytes();
  Rgba([red, green, blue, u8::MAX])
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

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn fills_rectangles_by_coverage_without_seams_where_they_meet() {
    let red = Rgba([255, 0, 0, 255]);
    let blue = Rgba([0, 0, 255, 255]);
    let mut canvas = RgbaImage::new(3, 1);

    fill_rect(&mut canvas, Rect::new(0.5, 0.0, 1.0, 1.0), red);
    assert_eq!(canvas.get_pixel(0, 0), &Rgba([255, 0, 0, 128]));

    let halves = [
      (Rect::new(0.0, 0.0, 1.0, 1.0), Rect::new(2.0, 0.0, 0.5, 1.0)),
      (Rect::new(1.0, 0.0, 1.0, 1.0), Rect::new(2.5, 0.0, 0.5, 1.0)),
    ];
    draw_images(&mut canvas, &halves, |x, _| [red, blue][x as usize]);
    assert_eq!(canvas.get_pixel(2, 0), &Rgba([128, 0, 128, 255]));
  }
}
