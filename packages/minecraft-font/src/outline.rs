use statsify_minecraft_font::{Bitmap, Glyph, SHEAR_ORIGIN, SHEAR_RUN_PER_RISE};

const RIGHT: u8 = 1;
const DOWN: u8 = 2;
const LEFT: u8 = 4;
const UP: u8 = 8;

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

pub fn outline(glyph: &Glyph, style: Style) -> Outline {
  let bold = if style.is_bold() {
    glyph.bold_offset
  } else {
    0
  };
  let factor = glyph.units_per_texel / gcd(glyph.units_per_texel, bold);
  let texel = glyph.units_per_texel / factor;
  let bitmap = upscale(&glyph.bitmap, factor as usize);
  let shift = (bold / texel) as isize;

  let styled = Bitmap::from_fn(bitmap.width() + shift as usize, bitmap.height(), |x, y| {
    let (x, y) = (x as isize, y as isize);
    bitmap.get(x, y) || (shift > 0 && bitmap.get(x - shift, y))
  });

  let shear = i32::from(style.is_italic());
  let left = -glyph.hang.unwrap_or(0);

  let contours = trace(&styled)
    .into_iter()
    .map(|contour| {
      contour
        .into_iter()
        .map(|(x, y)| {
          let y = glyph.top - y * texel;
          (
            left + x * texel + shear * (y - SHEAR_ORIGIN) / SHEAR_RUN_PER_RISE,
            y,
          )
        })
        .collect()
    })
    .collect();

  Outline {
    contours,
    advance: glyph.advance + if glyph.hang.is_some() { 0 } else { bold },
  }
}

fn upscale(bitmap: &Bitmap, factor: usize) -> Bitmap {
  if factor == 1 {
    return bitmap.clone();
  }

  Bitmap::from_fn(bitmap.width() * factor, bitmap.height() * factor, |x, y| {
    bitmap.get((x / factor) as isize, (y / factor) as isize)
  })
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
  let (width, height) = (bitmap.width(), bitmap.height());
  let columns = width + 1;
  let mut edges = vec![0u8; columns * (height + 1)];

  for y in 0..height {
    for x in 0..width {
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
  use statsify_minecraft_font::{CELL_TOP, UNITS_PER_PIXEL};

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
      hang: None,
    }
  }

  #[test]
  fn shears_italic_like_minecraft() {
    let outline = outline(&pixel(UNITS_PER_PIXEL), Style::Italic);
    assert_eq!(
      outline.contours,
      vec![vec![(256, 896), (224, 768), (96, 768), (128, 896)]]
    );
  }

  #[test]
  fn draws_bold_as_two_copies() {
    let outline = outline(&pixel(UNITS_PER_PIXEL / 2), Style::Bold);
    assert_eq!(outline.contours.len(), 2);
    assert_eq!(outline.advance, 3 * UNITS_PER_PIXEL);
  }
}
