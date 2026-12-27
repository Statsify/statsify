pub const UNITS_PER_PIXEL: i32 = 128;
pub const HALF_PIXEL: i32 = UNITS_PER_PIXEL / 2;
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
  pub advance: i32,
  /// How far right bold's last copy moves.
  pub bold_offset: i32,
  /// How far left of the pen a non-spacing mark starts, to draw over the previous glyph.
  pub hang: Option<i32>,
}
