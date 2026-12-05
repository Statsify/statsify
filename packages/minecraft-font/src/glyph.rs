use crate::Result;

pub const UNITS_PER_PIXEL: i32 = 128;
pub const CELL_TOP: i32 = 7 * UNITS_PER_PIXEL;

// Minecraft shears italic quads 1px right at the cell's top and 1px left at its bottom.
const SHEAR_ORIGIN: i32 = 3 * UNITS_PER_PIXEL;
const SHEAR_RUN_PER_RISE: i32 = 4;

const RIGHT: u8 = 1;
const DOWN: u8 = 2;
const LEFT: u8 = 4;
const UP: u8 = 8;

#[derive(Clone, PartialEq, Eq, Hash)]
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

  pub fn empty() -> Self {
    Self {
      width: 0,
      height: 0,
      pixels: Vec::new(),
    }
  }

  fn get(&self, x: isize, y: isize) -> bool {
    x >= 0
      && y >= 0
      && (x as usize) < self.width
      && (y as usize) < self.height
      && self.pixels[y as usize * self.width + x as usize]
  }

  fn upscale(&self, factor: usize) -> Self {
    if factor == 1 {
      return self.clone();
    }

    Self::from_fn(self.width * factor, self.height * factor, |x, y| {
      self.pixels[(y / factor) * self.width + x / factor]
    })
  }
}

#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Glyph {
  pub bitmap: Bitmap,
  pub units_per_texel: i32,
  pub top: i32,
  pub advance: i32,
  pub bold_offset: i32,
  pub bold_advance: i32,
}

pub struct Outline {
  pub contours: Vec<Vec<(i32, i32)>>,
  pub advance: i32,
}

#[derive(Clone, Copy)]
pub enum Style {
  Regular,
  Bold,
  Italic,
  BoldItalic,
}

impl Style {
  pub const ALL: [Style; 4] = [
    Style::Regular,
    Style::Bold,
    Style::Italic,
    Style::BoldItalic,
  ];

  pub fn is_bold(self) -> bool {
    matches!(self, Style::Bold | Style::BoldItalic)
  }

  pub fn is_italic(self) -> bool {
    matches!(self, Style::Italic | Style::BoldItalic)
  }

  pub fn name(self) -> &'static str {
    match self {
      Style::Regular => "Regular",
      Style::Bold => "Bold",
      Style::Italic => "Italic",
      Style::BoldItalic => "Bold Italic",
    }
  }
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

impl Glyph {
  pub fn outline(&self, style: Style) -> Outline {
    let bold = if style.is_bold() { self.bold_offset } else { 0 };
    let factor = self.units_per_texel / gcd(self.units_per_texel, bold);
    let texel = self.units_per_texel / factor;
    let bitmap = self.bitmap.upscale(factor as usize);
    let shift = (bold / texel) as isize;

    let styled = Bitmap::from_fn(bitmap.width + shift as usize, bitmap.height, |x, y| {
      let (x, y) = (x as isize, y as isize);
      bitmap.get(x, y) || (shift > 0 && bitmap.get(x - shift, y))
    });

    let shear = if style.is_italic() { 1 } else { 0 };

    let contours = trace(&styled)
      .into_iter()
      .map(|contour| {
        contour
          .into_iter()
          .map(|(x, y)| {
            let y = self.top - y * texel;
            (
              x * texel + shear * (y - SHEAR_ORIGIN) / SHEAR_RUN_PER_RISE,
              y,
            )
          })
          .collect()
      })
      .collect();

    let advance = self.advance
      + if style.is_bold() {
        self.bold_advance
      } else {
        0
      };

    Outline { contours, advance }
  }
}

fn gcd(a: i32, b: i32) -> i32 {
  if b == 0 { a } else { gcd(b, a % b) }
}

fn clockwise(direction: u8) -> u8 {
  if direction == UP {
    RIGHT
  } else {
    direction << 1
  }
}

fn counter_clockwise(direction: u8) -> u8 {
  if direction == RIGHT {
    UP
  } else {
    direction >> 1
  }
}

fn trace(bitmap: &Bitmap) -> Vec<Vec<(i32, i32)>> {
  let columns = bitmap.width + 1;
  let mut edges = vec![0u8; columns * (bitmap.height + 1)];

  for y in 0..bitmap.height {
    for x in 0..bitmap.width {
      let (ix, iy) = (x as isize, y as isize);

      if !bitmap.get(ix, iy) {
        continue;
      }

      if !bitmap.get(ix, iy - 1) {
        edges[y * columns + x] |= RIGHT;
      }

      if !bitmap.get(ix + 1, iy) {
        edges[y * columns + x + 1] |= DOWN;
      }

      if !bitmap.get(ix, iy + 1) {
        edges[(y + 1) * columns + x + 1] |= LEFT;
      }

      if !bitmap.get(ix - 1, iy) {
        edges[(y + 1) * columns + x] |= UP;
      }
    }
  }

  let mut contours = Vec::new();

  for start in 0..edges.len() {
    while edges[start] != 0 {
      let start_direction = edges[start] & edges[start].wrapping_neg();
      let mut vertex = start;
      let mut direction = start_direction;
      let mut points = Vec::new();

      loop {
        edges[vertex] &= !direction;

        vertex = match direction {
          RIGHT => vertex + 1,
          DOWN => vertex + columns,
          LEFT => vertex - 1,
          _ => vertex - columns,
        };

        let next = [
          clockwise(direction),
          direction,
          counter_clockwise(direction),
        ]
        .into_iter()
        .find(|&next| edges[vertex] & next != 0 || (vertex == start && next == start_direction))
        .expect("every traced edge continues");

        if next != direction {
          points.push(((vertex % columns) as i32, (vertex / columns) as i32));
        }

        if vertex == start && next == start_direction {
          break;
        }

        direction = next;
      }

      contours.push(points);
    }
  }

  contours
}

#[cfg(test)]
mod tests {
  use super::*;

  fn bitmap(rows: &[&str]) -> Bitmap {
    Bitmap::from_fn(rows[0].len(), rows.len(), |x, y| {
      rows[y].as_bytes()[x] == b'#'
    })
  }

  #[test]
  fn traces_a_square_clockwise() {
    assert_eq!(
      trace(&bitmap(&["##", "##"])),
      vec![vec![(2, 0), (2, 2), (0, 2), (0, 0)]]
    );
  }

  #[test]
  fn traces_holes_counter_clockwise() {
    let contours = trace(&bitmap(&["###", "#.#", "###"]));
    assert_eq!(
      contours,
      vec![
        vec![(3, 0), (3, 3), (0, 3), (0, 0)],
        vec![(1, 2), (2, 2), (2, 1), (1, 1)]
      ]
    );
  }

  #[test]
  fn keeps_diagonal_pixels_apart() {
    let contours = trace(&bitmap(&["#.", ".#"]));
    assert_eq!(
      contours,
      vec![
        vec![(1, 0), (1, 1), (0, 1), (0, 0)],
        vec![(2, 1), (2, 2), (1, 2), (1, 1)]
      ]
    );
  }

  fn pixel(units_per_texel: i32) -> Glyph {
    Glyph {
      bitmap: bitmap(&["#"]),
      units_per_texel,
      top: CELL_TOP,
      advance: 2 * UNITS_PER_PIXEL,
      bold_offset: UNITS_PER_PIXEL,
      bold_advance: UNITS_PER_PIXEL,
    }
  }

  #[test]
  fn shears_italic_like_minecraft() {
    let outline = pixel(UNITS_PER_PIXEL).outline(Style::Italic);
    assert_eq!(
      outline.contours,
      vec![vec![(256, 896), (224, 768), (96, 768), (128, 896)]]
    );
  }

  #[test]
  fn draws_bold_as_two_copies() {
    let outline = pixel(UNITS_PER_PIXEL / 2).outline(Style::Bold);
    assert_eq!(outline.contours.len(), 2);
    assert_eq!(outline.advance, 3 * UNITS_PER_PIXEL);
  }
}
