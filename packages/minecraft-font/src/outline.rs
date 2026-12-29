use crate::glyph::{Bitmap, Glyph, UNITS_PER_PIXEL};

const CELL_TOP: i32 = 7 * UNITS_PER_PIXEL;

// Minecraft shears italic quads 1px right at the cell's top and 1px left at its bottom.
const SHEAR_ORIGIN: i32 = 3 * UNITS_PER_PIXEL;
const SHEAR_RUN_PER_RISE: i32 = 4;

pub struct Outline {
  pub contours: Vec<[(i32, i32); 4]>,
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
  let texel = glyph.units_per_texel;
  let last_copy = if style.is_bold() {
    (glyph.bold_offset / texel) as usize
  } else {
    0
  };

  let bitmap = &glyph.bitmap;
  let styled = Bitmap::from_fn(bitmap.width() + last_copy, bitmap.height(), |x, y| {
    (0..=last_copy.min(x)).any(|copy| bitmap.get(x - copy, y))
  });

  let shear = i32::from(style.is_italic());
  let left = -glyph.hang.unwrap_or(0);

  let to_font_units = |(x, y)| {
    let y = CELL_TOP - y * texel;
    let slant = shear * (y - SHEAR_ORIGIN) / SHEAR_RUN_PER_RISE;
    (left + x * texel + slant, y)
  };

  let rectangles = split_into_rectangles(&styled).into_iter();
  let contours = rectangles.map(|corners| corners.map(to_font_units));

  let is_widened = style.is_bold() && glyph.hang.is_none();

  Outline {
    contours: contours.collect(),
    advance: glyph.advance + i32::from(is_widened) * UNITS_PER_PIXEL,
  }
}

fn split_into_rectangles(bitmap: &Bitmap) -> Vec<[(i32, i32); 4]> {
  let mut rectangles = Vec::new();

  for y in 0..bitmap.height() {
    let mut x = 0;

    while x < bitmap.width() {
      let start = x;

      while bitmap.get(x, y) {
        x += 1;
      }

      if x > start {
        let (left, right, top) = (start as i32, x as i32, y as i32);
        rectangles.push([(right, top), (right, top + 1), (left, top + 1), (left, top)]);
      }

      x += 1;
    }
  }

  rectangles
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::glyph::HALF_PIXEL;

  fn bitmap(rows: &[&str]) -> Bitmap {
    Bitmap::from_fn(rows[0].len(), rows.len(), |x, y| {
      rows[y].as_bytes()[x] == b'#'
    })
  }

  #[test]
  fn splits_each_row_at_its_gaps() {
    assert_eq!(
      split_into_rectangles(&bitmap(&["##.#", "...."])),
      [
        [(2, 0), (2, 1), (0, 1), (0, 0)],
        [(4, 0), (4, 1), (3, 1), (3, 0)]
      ]
    );
  }

  fn texel(units_per_texel: i32, bold_offset: i32) -> Glyph {
    Glyph {
      bitmap: bitmap(&["#"]),
      units_per_texel,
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
      [[(256, 896), (224, 768), (96, 768), (128, 896)]]
    );
  }

  #[test]
  fn fills_bold_up_to_its_last_copy() {
    for bold_offset in [HALF_PIXEL, UNITS_PER_PIXEL] {
      let outline = outline(&texel(HALF_PIXEL, bold_offset), Style::Bold);
      let right = HALF_PIXEL + bold_offset;
      assert_eq!(
        outline.contours,
        [[(right, 896), (right, 832), (0, 832), (0, 896)]]
      );
      assert_eq!(outline.advance, 3 * UNITS_PER_PIXEL);
    }
  }
}
