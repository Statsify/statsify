use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::ops::Range;
use std::path::Path;

use image::RgbaImage;
use rayon::prelude::*;

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::packs::Packs;
use crate::subsets::Selection;
use crate::{Result, SourceFont};

const FONT_FOLDER: &str = "assets/minecraft/textures/font";
const GLYPH_SIZES: &str = "assets/minecraft/font/glyph_sizes.bin";
const TEXT_HEIGHT: u32 = 8;
const GLYPH_SIZE_COLUMNS: u32 = 16;
const SPACE_ADVANCE: i32 = 4 * UNITS_PER_PIXEL;
const STRIKEOUT_TOP: i32 = 4 * UNITS_PER_PIXEL;
// 1.8.9 offsets every bold copy by 1px; only the forced unicode font option halves it.
const BOLD: i32 = UNITS_PER_PIXEL;

pub fn load(packs: &Packs, positions: &Path, selection: &Selection) -> Result<SourceFont> {
  let positions: Vec<Vec<String>> = serde_json::from_slice(&fs::read(positions)?)?;
  let glyph_sizes = fs::read(packs.require(GLYPH_SIZES)?)?;

  if glyph_sizes.len() != 0x10000 {
    return Err(
      format!(
        "{GLYPH_SIZES} has {} bytes instead of 65536",
        glyph_sizes.len()
      )
      .into(),
    );
  }

  let mut ascii = Vec::new();

  for (row, codepoints) in positions.iter().enumerate() {
    for (column, hex) in codepoints.iter().enumerate() {
      let character = char::from_u32(u32::from_str_radix(hex, 16)?)
        .ok_or_else(|| format!("{hex} in the ascii layout is not a character"))?;

      if character != '\0' {
        ascii.push((character, column as u32, row as u32));
      }
    }
  }

  let ascii_chars = ascii
    .iter()
    .map(|&(character, ..)| character)
    .collect::<HashSet<_>>();

  let pages = (0..=0xFFu32)
    .into_par_iter()
    .filter(|page| (page * 256..(page + 1) * 256).any(|codepoint| selection.contains(codepoint)))
    .filter_map(|page| {
      Some((
        page,
        packs.find(&format!("{FONT_FOLDER}/unicode_page_{page:02x}.png"))?,
      ))
    })
    .map(|(page, path)| Ok((page, image::open(path)?.into_rgba8())))
    .collect::<Result<Vec<_>>>()?;

  let mut glyphs = BTreeMap::new();

  let image = packs.image(&format!("{FONT_FOLDER}/ascii.png"))?;
  let cell = image.width() / 16;
  let ascii_texel = units_per_texel(cell, TEXT_HEIGHT)?;

  for (character, column, row) in ascii {
    if !selection.contains(character as u32) {
      continue;
    }

    let (x, y) = (column * cell, row * cell);

    let ink_width = (0..cell)
      .rev()
      .find(|&dx| (0..cell).any(|dy| image.get_pixel(x + dx, y + dy)[3] != 0))
      .map_or(0, |dx| dx + 1);

    let width = (0.5 + f64::from(ink_width as f32 * (TEXT_HEIGHT as f32 / cell as f32))) as i32 + 1;

    let glyph = Glyph {
      bitmap: cut(&image, x, y, 0..ink_width, cell),
      units_per_texel: ascii_texel,
      top: CELL_TOP,
      advance: if character == ' ' {
        SPACE_ADVANCE
      } else {
        width * UNITS_PER_PIXEL
      },
      bold_offset: BOLD,
      bold_advance: BOLD,
    };

    glyphs.insert(character, glyph);
  }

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

      if size == 0 || ascii_chars.contains(&character) || !selection.contains(codepoint) {
        continue;
      }

      let (start, end) = (u32::from(size >> 4), u32::from(size & 0xF) + 1);
      let (x, y) = ((index % 16) * cell, (index / 16) * cell);

      let glyph = Glyph {
        bitmap: cut(
          image,
          x,
          y,
          start * texels_per_column..end * texels_per_column,
          cell,
        ),
        units_per_texel: texel,
        top: CELL_TOP,
        advance: (end - start) as i32 * UNITS_PER_PIXEL / 2 + UNITS_PER_PIXEL,
        bold_offset: BOLD,
        bold_advance: BOLD,
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(SourceFont {
    glyphs,
    strikeout_top: STRIKEOUT_TOP,
  })
}

fn cut(image: &RgbaImage, x: u32, y: u32, columns: Range<u32>, height: u32) -> Bitmap {
  Bitmap::from_fn(columns.len(), height as usize, |dx, dy| {
    image.get_pixel(x + columns.start + dx as u32, y + dy as u32)[3] != 0
  })
}
