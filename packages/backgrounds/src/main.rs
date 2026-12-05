use std::fs::{self, File};
use std::io::{self, BufWriter, ErrorKind};
use std::path::Path;

use image::{ImageReader, ImageResult, Rgba, RgbaImage, imageops};
use image_webp::{ColorType, EncoderParams, WebPEncoder};
use rayon::prelude::*;

const ASSETS_PATH: &str = "../../assets";
// Skia's blur(13px) filter, which uses half the radius as the standard deviation
const SIGMA: f32 = 6.5;
// Wider than image's kernel, so the edges fade into transparency instead of repeating
const PADDING: u32 = 24;
const DARKEN: f32 = 0.3;
const QUALITY: u8 = 95;

fn main() -> ImageResult<()> {
  let assets = Path::new(ASSETS_PATH);
  let source = if assets.join("private/LICENSE").exists() {
    "private"
  } else {
    "public"
  };

  let input = assets.join(source).join("backgrounds");
  let output = assets.join(source).join("out/backgrounds");

  if let Err(error) = fs::remove_dir_all(&output)
    && error.kind() != ErrorKind::NotFound
  {
    return Err(error.into());
  }
  fs::create_dir_all(&output)?;

  let paths = fs::read_dir(&input)?
    .map(|entry| entry.map(|entry| entry.path()))
    .collect::<Result<Vec<_>, _>>()?;

  let mut params = EncoderParams::default();
  params.use_lossy = true;
  params.lossy_quality = QUALITY;

  println!("Generating {} backgrounds...", paths.len());

  paths.par_iter().try_for_each(|path| {
    // Some .png backgrounds are JPEGs
    let image = ImageReader::open(path)?.with_guessed_format()?.decode()?;
    let background = blur(image.into_rgba8());
    let (width, height) = background.dimensions();

    let name = Path::new(path.file_stem().unwrap_or_default()).with_extension("webp");
    let mut encoder = WebPEncoder::new(BufWriter::new(File::create(output.join(name))?));
    encoder.set_params(params.clone());
    encoder
      .encode(&background, width, height, ColorType::Rgba8)
      .map_err(|error| io::Error::other(error).into())
  })
}

fn blur(mut background: RgbaImage) -> RgbaImage {
  let (width, height) = background.dimensions();

  for pixel in background.pixels_mut() {
    *pixel = premultiply(*pixel);
  }

  let mut padded = RgbaImage::new(width + 2 * PADDING, height + 2 * PADDING);
  imageops::replace(&mut padded, &background, PADDING.into(), PADDING.into());
  let blurred = imageops::blur(&padded, SIGMA);

  let mut background = imageops::crop_imm(&blurred, PADDING, PADDING, width, height).to_image();
  for pixel in background.pixels_mut() {
    *pixel = darken(*pixel);
  }

  background
}

fn premultiply(Rgba([r, g, b, a]): Rgba<u8>) -> Rgba<u8> {
  let channel = |c: u8| ((u16::from(c) * u16::from(a) + 127) / 255) as u8;
  Rgba([channel(r), channel(g), channel(b), a])
}

// Takes a premultiplied pixel and returns it unpremultiplied
fn darken(Rgba([r, g, b, a]): Rgba<u8>) -> Rgba<u8> {
  let alpha = f32::from(a) / 255.0 * (1.0 - DARKEN) + DARKEN;
  let channel = |c: u8| (f32::from(c) * (1.0 - DARKEN) / alpha).round() as u8;
  Rgba([
    channel(r),
    channel(g),
    channel(b),
    (alpha * 255.0).round() as u8,
  ])
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn darkens_opaque_pixels() {
    assert_eq!(darken(Rgba([255, 100, 0, 255])), Rgba([179, 70, 0, 255]));
  }

  #[test]
  fn darkens_transparent_pixels_to_black() {
    assert_eq!(darken(Rgba([0, 0, 0, 0])), Rgba([0, 0, 0, 77]));
  }

  #[test]
  fn darkens_translucent_pixels_unpremultiplied() {
    assert_eq!(
      darken(Rgba([100, 100, 100, 128])),
      Rgba([107, 107, 107, 166])
    );
  }
}
