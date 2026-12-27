use std::collections::BTreeMap;
use std::ops::RangeInclusive;

use image::RgbaImage;
use rayon::prelude::*;
use unicode_properties::{GeneralCategory, UnicodeGeneralCategory};

use crate::Result;
use crate::glyph::{Bitmap, Glyph, HALF_PIXEL, UNITS_PER_PIXEL};
use crate::packs::Packs;

const FONT_FOLDER: &str = "assets/minecraft/textures/font";
const GLYPH_SIZES: &str = "assets/minecraft/font/glyph_sizes.bin";
const PAGES: u32 = 256;
const PAGE_LENGTH: u32 = 256;
const CHARACTERS: usize = (PAGES * PAGE_LENGTH) as usize;
const SHEET_COLUMNS: u32 = 16;
const TEXT_HEIGHT: u32 = 8;
const CELL_UNITS: u32 = TEXT_HEIGHT * UNITS_PER_PIXEL as u32;
const GLYPH_SIZE_COLUMNS: u32 = 16;
const SPACE_WIDTH: i32 = 4;
const RING_HEIGHT: usize = 5;
const RING_WIDTHS: RangeInclusive<usize> = 5..=7;

pub fn load(
  packs: &Packs,
  positions: &[u8],
  include: impl Fn(char) -> bool,
) -> Result<BTreeMap<char, Glyph>> {
  let glyph_sizes = packs.require(GLYPH_SIZES)?;
  let size_count = glyph_sizes.len();

  if size_count != CHARACTERS {
    return Err(format!("{GLYPH_SIZES} has {size_count} bytes instead of {CHARACTERS}").into());
  }

  let mut glyphs = BTreeMap::new();

  // 1.8.9's unicode pages draw most spaces as labeled boxes.
  for character in ('\0'..=char::MAX).filter(|character| character.is_whitespace()) {
    if include(character) {
      glyphs.insert(character, space());
    }
  }

  let ascii = Sheet::new(&packs.require(&format!("{FONT_FOLDER}/ascii.png"))?)?;

  for (character, column, row) in ascii_cells(positions)? {
    if include(character) && !glyphs.contains_key(&character) {
      glyphs.insert(character, ascii.ascii_glyph(column, row));
    }
  }

  for (page, sheet) in load_pages(packs, &include)? {
    for character in page_characters(page) {
      let size = glyph_sizes[character as usize];

      if size != 0 && include(character) && !glyphs.contains_key(&character) {
        glyphs.insert(character, sheet.unicode_glyph(character, size));
      }
    }
  }

  Ok(glyphs)
}

fn space() -> Glyph {
  Glyph {
    bitmap: Bitmap::default(),
    units_per_texel: UNITS_PER_PIXEL,
    advance: SPACE_WIDTH * UNITS_PER_PIXEL,
    bold_offset: UNITS_PER_PIXEL,
    hang: None,
  }
}

fn ascii_cells(positions: &[u8]) -> Result<Vec<(char, u32, u32)>> {
  let rows: Vec<Vec<String>> = serde_json::from_slice(positions)?;
  let mut cells = Vec::new();

  for (row, codepoints) in (0..).zip(rows) {
    for (column, hex) in (0..).zip(codepoints) {
      let character = char::try_from(u32::from_str_radix(&hex, 16)?)?;
      cells.push((character, column, row));
    }
  }

  Ok(cells)
}

fn page_characters(page: u32) -> impl Iterator<Item = char> {
  let first = page * PAGE_LENGTH;
  (first..first + PAGE_LENGTH).filter_map(char::from_u32)
}

fn load_pages(packs: &Packs, include: impl Fn(char) -> bool) -> Result<Vec<(u32, Sheet)>> {
  let mut pngs = Vec::new();

  for page in 0..PAGES {
    if !page_characters(page).any(&include) {
      continue;
    }

    if let Some(png) = packs.read(&format!("{FONT_FOLDER}/unicode_page_{page:02x}.png"))? {
      pngs.push((page, png));
    }
  }

  let pages = pngs.into_par_iter();
  pages
    .map(|(page, png)| Ok((page, Sheet::new(&png)?)))
    .collect()
}

/// A font texture, 16 square cells wide.
struct Sheet {
  image: RgbaImage,
  cell: u32,
  units_per_texel: i32,
}

impl Sheet {
  fn new(png: &[u8]) -> Result<Self> {
    let image = image::load_from_memory(png)?.into_rgba8();
    let cell = image.width() / SHEET_COLUMNS;

    if cell == 0 || !CELL_UNITS.is_multiple_of(cell) || !(CELL_UNITS / cell).is_multiple_of(4) {
      return Err(format!("{cell}px font texture cells are not a supported scale").into());
    }

    Ok(Self {
      image,
      cell,
      units_per_texel: (CELL_UNITS / cell) as i32,
    })
  }

  fn is_ink(&self, x: u32, y: u32) -> bool {
    self.image.get_pixel(x, y)[3] != 0
  }

  fn bitmap(&self, left: u32, top: u32, width: u32) -> Bitmap {
    Bitmap::from_fn(width as usize, self.cell as usize, |x, y| {
      self.is_ink(left + x as u32, top + y as u32)
    })
  }

  fn ascii_glyph(&self, column: u32, row: u32) -> Glyph {
    let (left, top) = (column * self.cell, row * self.cell);
    let is_column_inked = |x: &u32| (0..self.cell).any(|y| self.is_ink(left + x, top + y));

    let last_inked = (0..self.cell).rev().find(is_column_inked);
    let width = last_inked.map_or(0, |x| x + 1);
    let rounded_width = (width * TEXT_HEIGHT + self.cell / 2) / self.cell;

    Glyph {
      bitmap: self.bitmap(left, top, width),
      units_per_texel: self.units_per_texel,
      advance: (rounded_width as i32 + 1) * UNITS_PER_PIXEL,
      bold_offset: UNITS_PER_PIXEL,
      hang: None,
    }
  }

  /// `size` packs the cell's first and last inked columns, out of 16, into four bits each.
  fn unicode_glyph(&self, character: char, size: u8) -> Glyph {
    let index = character as u32 % PAGE_LENGTH;
    let (start, end) = (u32::from(size >> 4), u32::from(size & 0xF) + 1);
    let columns = end - start;

    let texels_per_column = self.cell / GLYPH_SIZE_COLUMNS;
    let left = (index % SHEET_COLUMNS) * self.cell + start * texels_per_column;
    let top = (index / SHEET_COLUMNS) * self.cell;

    let glyph = Glyph {
      bitmap: self.bitmap(left, top, columns * texels_per_column),
      units_per_texel: self.units_per_texel,
      advance: columns as i32 * HALF_PIXEL + UNITS_PER_PIXEL,
      bold_offset: UNITS_PER_PIXEL,
      hang: None,
    };

    if character.general_category() != GeneralCategory::NonspacingMark {
      return glyph;
    }

    match Ring::find(&glyph.bitmap) {
      Some(ring) => ring.into_mark(glyph, start),
      None => glyph,
    }
  }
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
    for width in RING_WIDTHS {
      for y in 0..(bitmap.height() + 1).saturating_sub(RING_HEIGHT) {
        for x in 0..(bitmap.width() + 1).saturating_sub(width) {
          let ring = Ring { x, y, width };

          if ring.is_drawn_in(bitmap) {
            return Some(ring);
          }
        }
      }
    }

    None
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
      units_per_texel: HALF_PIXEL,
      advance: 9 * HALF_PIXEL,
      bold_offset: HALF_PIXEL,
      hang: None,
    };
    let mark = Ring::find(&glyph.bitmap).unwrap().into_mark(glyph, 1);

    assert_eq!(mark.advance, 0);
    assert_eq!(mark.hang, Some(9 * HALF_PIXEL));
    assert!(!mark.bitmap.get(0, 8) && mark.bitmap.get(2, 0));
  }
}
