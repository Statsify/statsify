use std::collections::BTreeMap;
use std::ops::RangeInclusive;

use image::RgbaImage;
use rayon::prelude::*;
use unicode_properties::{GeneralCategory, UnicodeGeneralCategory};

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::modern::{self, BitmapProvider};
use crate::{Resources, Result, require};

const ASCII: &str = "font/ascii.png";
const FONT_FOLDER: &str = "assets/minecraft/textures/font";
const GLYPH_SIZES: &str = "assets/minecraft/font/glyph_sizes.bin";
const PAGES: u32 = 256;
const PAGE_LENGTH: u32 = 256;
const CHARACTERS: usize = (PAGES * PAGE_LENGTH) as usize;
const PAGE_COLUMNS: u32 = 16;
const TEXT_HEIGHT: u32 = 8;
const GLYPH_SIZE_COLUMNS: u32 = 16;
const SPACE_WIDTH: f32 = 4.0;
// 1.8.9 offsets bold unicode glyphs by a full pixel too, unless the player forces the unicode font.
const BOLD: i32 = UNITS_PER_PIXEL;
const RING_HEIGHT: usize = 5;
const RING_WIDTHS: RangeInclusive<usize> = 5..=7;

/// `positions` is the `ascii.png` layout, like the bot's `packages/rendering/positions.json`.
pub fn load(
  resources: &dyn Resources,
  positions: &[u8],
  include: &dyn Fn(char) -> bool,
) -> Result<BTreeMap<char, Glyph>> {
  let ascii = ascii_provider(positions)?;
  let glyph_sizes = require(resources, GLYPH_SIZES)?;

  let size_count = glyph_sizes.len();

  if size_count != CHARACTERS {
    return Err(format!("{GLYPH_SIZES} has {size_count} bytes instead of {CHARACTERS}").into());
  }

  // 1.8.9's unicode pages draw most spaces as labeled boxes.
  let spaces = ('\0'..=char::MAX)
    .filter(|character| character.is_whitespace())
    .map(|character| (character, SPACE_WIDTH));

  let mut glyphs = BTreeMap::new();
  modern::add_spaces(spaces, include, &mut glyphs);
  modern::add_bitmap(resources, &ascii, include, &mut glyphs)?;

  for page in load_pages(resources, include)? {
    for character in page_characters(page.number) {
      let size = glyph_sizes[character as usize];

      if size != 0 && modern::is_wanted(character, include, &glyphs) {
        glyphs.insert(character, page.glyph(character, size));
      }
    }
  }

  Ok(glyphs)
}

fn ascii_provider(positions: &[u8]) -> Result<BitmapProvider> {
  let rows: Vec<Vec<String>> = serde_json::from_slice(positions)?;
  let mut chars = Vec::with_capacity(rows.len());

  for row in rows {
    let mut characters = String::new();

    for hex in row {
      characters.push(char::try_from(u32::from_str_radix(&hex, 16)?)?);
    }

    chars.push(characters);
  }

  Ok(BitmapProvider {
    file: ASCII.to_string(),
    height: TEXT_HEIGHT,
    ascent: CELL_TOP / UNITS_PER_PIXEL,
    chars,
  })
}

fn page_characters(page: u32) -> impl Iterator<Item = char> {
  let first = page * PAGE_LENGTH;
  (first..first + PAGE_LENGTH).filter_map(char::from_u32)
}

fn load_pages(resources: &dyn Resources, include: &dyn Fn(char) -> bool) -> Result<Vec<Page>> {
  let mut pngs = Vec::new();

  for number in 0..PAGES {
    if !page_characters(number).any(include) {
      continue;
    }

    let path = format!("{FONT_FOLDER}/unicode_page_{number:02x}.png");

    if let Some(png) = resources.read(&path)? {
      pngs.push((number, png));
    }
  }

  let pages = pngs.into_par_iter();
  pages.map(|(number, png)| Page::new(number, &png)).collect()
}

/// One image of 1.8.9's unicode font, a 16 by 16 grid of square cells.
struct Page {
  number: u32,
  image: RgbaImage,
  cell: u32,
  units_per_texel: i32,
}

impl Page {
  fn new(number: u32, png: &[u8]) -> Result<Self> {
    let image = image::load_from_memory(png)?.into_rgba8();
    let cell = image.width() / PAGE_COLUMNS;

    Ok(Self {
      number,
      image,
      cell,
      units_per_texel: units_per_texel(cell, TEXT_HEIGHT)?,
    })
  }

  /// `size` packs the cell's first and last inked columns, out of 16, into four bits each.
  fn glyph(&self, character: char, size: u8) -> Glyph {
    let index = character as u32 % PAGE_LENGTH;
    let (start, end) = (u32::from(size >> 4), u32::from(size & 0xF) + 1);
    let columns = end - start;

    let texels_per_column = self.cell / GLYPH_SIZE_COLUMNS;
    let left = (index % PAGE_COLUMNS) * self.cell + start * texels_per_column;
    let top = (index / PAGE_COLUMNS) * self.cell;
    let width = columns * texels_per_column;

    let bitmap = Bitmap::from_fn(width as usize, self.cell as usize, |x, y| {
      let pixel = self.image.get_pixel(left + x as u32, top + y as u32);
      pixel[3] != 0
    });

    let glyph = Glyph {
      bitmap,
      units_per_texel: self.units_per_texel,
      top: CELL_TOP,
      advance: columns as i32 * UNITS_PER_PIXEL / 2 + UNITS_PER_PIXEL,
      bold_offset: BOLD,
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
