pub const UNITS_PER_PIXEL: i32 = 128;
pub const HALF_PIXEL: i32 = UNITS_PER_PIXEL / 2;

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

  pub fn get(&self, x: usize, y: usize) -> bool {
    x < self.width && y < self.height && self.pixels[y * self.width + x]
  }
}

#[cfg(test)]
impl Bitmap {
  pub fn from_rows(rows: &[&str]) -> Self {
    Self::from_fn(rows[0].len(), rows.len(), |x, y| {
      rows[y].as_bytes()[x] == b'#'
    })
  }
}

/// Lengths are in font units, `UNITS_PER_PIXEL` to a pixel of 8px-tall text.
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
