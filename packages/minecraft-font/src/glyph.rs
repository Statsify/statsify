use crate::Result;

pub const UNITS_PER_PIXEL: i32 = 128;
pub const CELL_TOP: i32 = 7 * UNITS_PER_PIXEL;

// Minecraft shears italic quads 1px right at the cell's top and 1px left at its bottom.
pub const SHEAR_ORIGIN: i32 = 3 * UNITS_PER_PIXEL;
pub const SHEAR_RUN_PER_RISE: i32 = 4;

#[derive(Clone, Default, PartialEq, Eq, Hash)]
pub struct Bitmap {
  width: usize,
  height: usize,
  pixels: Vec<bool>,
}

impl Bitmap {
  pub fn from_fn(width: usize, height: usize, filled: impl Fn(usize, usize) -> bool) -> Self {
    let pixels = (0..height)
      .flat_map(|y| (0..width).map(move |x| (x, y)))
      .map(|(x, y)| filled(x, y))
      .collect();
    Self {
      width,
      height,
      pixels,
    }
  }

  pub fn width(&self) -> usize {
    self.width
  }

  pub fn height(&self) -> usize {
    self.height
  }

  pub fn get(&self, x: isize, y: isize) -> bool {
    x >= 0
      && y >= 0
      && (x as usize) < self.width
      && (y as usize) < self.height
      && self.pixels[y as usize * self.width + x as usize]
  }
}

/// Lengths are in `UNITS_PER_PIXEL` units of one 8px-tall text pixel.
#[derive(PartialEq, Eq, Hash)]
pub struct Glyph {
  pub bitmap: Bitmap,
  pub units_per_texel: i32,
  /// Height of the bitmap's top row above the baseline.
  pub top: i32,
  pub advance: i32,
  /// How far bold's second copy and the shadow move right.
  pub bold_offset: i32,
  /// How far left of the pen a non-spacing mark starts, to draw over the previous glyph.
  pub hang: Option<i32>,
}

pub fn units_per_texel(cell_height: u32, text_height: u32) -> Result<i32> {
  let units = UNITS_PER_PIXEL as u32 * text_height;

  if cell_height == 0
    || !units.is_multiple_of(cell_height)
    || !(units / cell_height).is_multiple_of(4)
  {
    return Err(
      format!("{cell_height}px texture cells for {text_height}px text are not a supported scale")
        .into(),
    );
  }

  Ok((units / cell_height) as i32)
}
