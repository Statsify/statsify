use statsify_minecraft_font::{
  Bitmap, Glyph, HALF_PIXEL, SHEAR_ORIGIN, SHEAR_RUN_PER_RISE, UNITS_PER_PIXEL,
};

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
  let texel = glyph.units_per_texel.min(HALF_PIXEL);
  let factor = (glyph.units_per_texel / texel) as usize;
  let copy_step = (HALF_PIXEL / texel) as usize;
  let last_copy = if style.is_bold() {
    (glyph.bold_offset / texel) as usize
  } else {
    0
  };

  let bitmap = &glyph.bitmap;
  let upscaled = |x: usize, y: usize| bitmap.get((x / factor) as isize, (y / factor) as isize);
  let (width, height) = (bitmap.width() * factor, bitmap.height() * factor);
  let styled = Bitmap::from_fn(width + last_copy, height, |x, y| {
    (0..=last_copy.min(x))
      .step_by(copy_step)
      .any(|copy| upscaled(x - copy, y))
  });

  let shear = i32::from(style.is_italic());
  let left = -glyph.hang.unwrap_or(0);

  let to_font_units = |(x, y)| {
    let y = glyph.top - y * texel;
    let slant = shear * (y - SHEAR_ORIGIN) / SHEAR_RUN_PER_RISE;
    (left + x * texel + slant, y)
  };

  let mut contours = Vec::new();

  for contour in trace(&styled) {
    contours.push(contour.into_iter().map(to_font_units).collect());
  }

  let is_widened = style.is_bold() && glyph.hang.is_none();

  Outline {
    contours,
    advance: glyph.advance + i32::from(is_widened) * UNITS_PER_PIXEL,
  }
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
      let start_direction = 1 << edges[start].trailing_zeros();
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
  use statsify_minecraft_font::CELL_TOP;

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

  fn texel(units_per_texel: i32, bold_offset: i32) -> Glyph {
    Glyph {
      bitmap: bitmap(&["#"]),
      units_per_texel,
      top: CELL_TOP,
      advance: 2 * UNITS_PER_PIXEL,
      bold_offset,
      hang: None,
    }
  }

  #[test]
  fn shears_italic_like_minecraft() {
    let outline = outline(&texel(UNITS_PER_PIXEL, UNITS_PER_PIXEL), Style::Italic);
    assert_eq!(
      outline.contours,
      vec![vec![(256, 896), (224, 768), (96, 768), (128, 896)]]
    );
  }

  #[test]
  fn fills_bold_up_to_its_last_copy() {
    for bold_offset in [HALF_PIXEL, UNITS_PER_PIXEL] {
      let outline = outline(&texel(HALF_PIXEL, bold_offset), Style::Bold);
      let right = HALF_PIXEL + bold_offset;
      assert_eq!(
        outline.contours,
        vec![vec![(right, 896), (right, 832), (0, 832), (0, 896)]]
      );
      assert_eq!(outline.advance, 3 * UNITS_PER_PIXEL);
    }
  }
}
