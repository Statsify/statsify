use std::collections::BTreeMap;
use std::ops::RangeInclusive;

use rayon::prelude::*;
use unicode_properties::{GeneralCategory, UnicodeGeneralCategory};

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::{Resources, Result, SourceFont, modern, require};

const ASCII: &str = "font/ascii.png";
const FONT_FOLDER: &str = "assets/minecraft/textures/font";
const GLYPH_SIZES: &str = "assets/minecraft/font/glyph_sizes.bin";
const TEXT_HEIGHT: u32 = 8;
const GLYPH_SIZE_COLUMNS: u32 = 16;
const SPACE_WIDTH: f32 = 4.0;
const STRIKEOUT_TOP: i32 = 4 * UNITS_PER_PIXEL;
// 1.8.9 offsets bold unicode glyphs by a full pixel too, unless the player forces the unicode font.
const BOLD: i32 = UNITS_PER_PIXEL;
const RING_HEIGHT: usize = 5;
const RING_WIDTHS: RangeInclusive<usize> = 5..=7;

/// `positions` is the `ascii.png` layout, like the bot's `packages/rendering/positions.json`.
pub fn load(
  resources: &dyn Resources,
  positions: &[u8],
  include: &dyn Fn(char) -> bool,
) -> Result<SourceFont> {
  let positions: Vec<Vec<String>> = serde_json::from_slice(positions)?;
  let glyph_sizes = require(resources, GLYPH_SIZES)?;

  if glyph_sizes.len() != 0x10000 {
    return Err(
      format!(
        "{GLYPH_SIZES} has {} bytes instead of 65536",
        glyph_sizes.len()
      )
      .into(),
    );
  }

  let ascii = positions
    .iter()
    .map(|row| {
      row
        .iter()
        .map(|hex| {
          char::from_u32(u32::from_str_radix(hex, 16)?)
            .ok_or_else(|| format!("{hex} in the ascii layout is not a character").into())
        })
        .collect::<Result<String>>()
    })
    .collect::<Result<Vec<_>>>()?;

  // 1.8.9's unicode pages draw most spaces as labeled boxes.
  let spaces = ('\0'..=char::MAX)
    .filter(|character| character.is_whitespace())
    .map(|character| (character.to_string(), SPACE_WIDTH))
    .collect();

  let mut glyphs = BTreeMap::new();
  modern::add_spaces(spaces, include, &mut glyphs)?;
  modern::add_bitmap(
    resources,
    ASCII,
    TEXT_HEIGHT,
    CELL_TOP / UNITS_PER_PIXEL,
    &ascii,
    include,
    &mut glyphs,
  )?;

  let pages = (0..=0xFFu32)
    .filter(|page| {
      (page * 256..(page + 1) * 256)
        .filter_map(char::from_u32)
        .any(include)
    })
    .filter_map(|page| {
      let png = resources.read(&format!("{FONT_FOLDER}/unicode_page_{page:02x}.png"));
      png.transpose().map(|png| Ok((page, png?)))
    })
    .collect::<Result<Vec<_>>>()?
    .into_par_iter()
    .map(|(page, png)| Ok((page, image::load_from_memory(&png)?.into_rgba8())))
    .collect::<Result<Vec<_>>>()?;

  for (page, image) in &pages {
    let cell = image.width() / 16;
    let texel = units_per_texel(cell, TEXT_HEIGHT)?;
    let texels_per_column = cell / GLYPH_SIZE_COLUMNS;

    for index in 0..256 {
      let codepoint = page * 256 + index;
      let size = glyph_sizes[codepoint as usize];

      let Some(character) = char::from_u32(codepoint) else {
        continue;
      };

      if size == 0 || glyphs.contains_key(&character) || !include(character) {
        continue;
      }

      let (start, end) = (u32::from(size >> 4), u32::from(size & 0xF) + 1);
      let x = (index % 16) * cell + start * texels_per_column;
      let y = (index / 16) * cell;
      let width = (end - start) * texels_per_column;

      let glyph = Glyph {
        bitmap: Bitmap::from_fn(width as usize, cell as usize, |dx, dy| {
          image.get_pixel(x + dx as u32, y + dy as u32)[3] != 0
        }),
        units_per_texel: texel,
        top: CELL_TOP,
        advance: (end - start) as i32 * UNITS_PER_PIXEL / 2 + UNITS_PER_PIXEL,
        bold_offset: BOLD,
        hang: None,
      };

      let ring = (character.general_category() == GeneralCategory::NonspacingMark)
        .then(|| Ring::find(&glyph.bitmap))
        .flatten();
      let glyph = match ring {
        Some(ring) => ring.into_mark(glyph, start),
        None => glyph,
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(SourceFont {
    glyphs,
    strikeout_top: STRIKEOUT_TOP,
  })
}

/// The six dots 1.8.9's unicode pages draw where a mark's base letter goes, centered in the
/// 8 or 16 texel cell the letter fills.
#[derive(Debug, PartialEq)]
struct Ring {
  x: usize,
  y: usize,
  width: usize,
}

impl Ring {
  fn find(bitmap: &Bitmap) -> Option<Self> {
    RING_WIDTHS
      .flat_map(|width| {
        (0..(bitmap.height() + 1).saturating_sub(RING_HEIGHT)).flat_map(move |y| {
          (0..(bitmap.width() + 1).saturating_sub(width)).map(move |x| Ring { x, y, width })
        })
      })
      .find(|ring| ring.is_drawn_in(bitmap))
  }

  fn dots(&self) -> [(usize, usize); 6] {
    let (left, right) = (self.x + 1, self.x + self.width - 2);
    [
      (left, self.y),
      (right, self.y),
      (self.x, self.y + 2),
      (self.x + self.width - 1, self.y + 2),
      (left, self.y + 4),
      (right, self.y + 4),
    ]
  }

  fn is_drawn_in(&self, bitmap: &Bitmap) -> bool {
    let dots = self.dots();
    (self.y..self.y + RING_HEIGHT)
      .flat_map(|y| (self.x..self.x + self.width).map(move |x| (x, y)))
      .all(|(x, y)| bitmap.get(x as isize, y as isize) == dots.contains(&(x, y)))
  }

  /// `start` is the texel column of the cell the glyph's bitmap starts at.
  fn into_mark(self, glyph: Glyph, start: u32) -> Glyph {
    let dots = self.dots();
    let bitmap = Bitmap::from_fn(glyph.bitmap.width(), glyph.bitmap.height(), |x, y| {
      glyph.bitmap.get(x as isize, y as isize) && !dots.contains(&(x, y))
    });
    // Ends the ring's cell 1px before the pen, where the previous glyph's ink ends.
    let cell_end = start as usize + 2 * self.x + self.width;

    Glyph {
      bitmap,
      advance: 0,
      hang: Some(UNITS_PER_PIXEL + cell_end as i32 * glyph.units_per_texel),
      ..glyph
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  const MAI_THO: [&str; 11] = [
    "..##...", "...#..#", "..####.", ".......", ".......", ".......", ".#..#..", ".......",
    "#....#.", ".......", ".#..#..",
  ];

  fn bitmap(rows: &[&str]) -> Bitmap {
    Bitmap::from_fn(rows[0].len(), rows.len(), |x, y| {
      rows[y].as_bytes()[x] == b'#'
    })
  }

  #[test]
  fn finds_only_an_empty_ring() {
    let ring = Ring {
      x: 0,
      y: 6,
      width: 6,
    };
    assert_eq!(Ring::find(&bitmap(&MAI_THO)), Some(ring));

    let mut struck = MAI_THO;
    struck[8] = "######.";
    assert_eq!(Ring::find(&bitmap(&struck)), None);
  }

  #[test]
  fn hangs_a_mark_where_its_ring_was() {
    let glyph = Glyph {
      bitmap: bitmap(&MAI_THO),
      units_per_texel: UNITS_PER_PIXEL / 2,
      top: CELL_TOP,
      advance: 9 * UNITS_PER_PIXEL / 2,
      bold_offset: BOLD,
      hang: None,
    };
    let mark = Ring::find(&glyph.bitmap).unwrap().into_mark(glyph, 1);

    assert_eq!(mark.advance, 0);
    assert_eq!(mark.hang, Some(9 * UNITS_PER_PIXEL / 2));
    assert!(!mark.bitmap.get(0, 8) && mark.bitmap.get(2, 0));
  }
}
