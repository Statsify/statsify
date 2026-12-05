use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use rayon::prelude::*;

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::packs::Packs;
use crate::subsets::Selection;
use crate::{Result, SourceFont, modern};

const ASCII: &str = "font/ascii.png";
const FONT_FOLDER: &str = "assets/minecraft/textures/font";
const GLYPH_SIZES: &str = "assets/minecraft/font/glyph_sizes.bin";
const TEXT_HEIGHT: u32 = 8;
const GLYPH_SIZE_COLUMNS: u32 = 16;
const SPACE_WIDTH: f32 = 4.0;
const STRIKEOUT_TOP: i32 = 4 * UNITS_PER_PIXEL;
// 1.8.9 offsets bold unicode glyphs by a full pixel too, unless the player forces the unicode font.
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

  // 1.8.9's pages draw most Unicode spaces as labeled boxes, so every space gets the 4px space.
  let spaces = ('\0'..=char::MAX)
    .filter(|character| character.is_whitespace())
    .map(|character| (character.to_string(), SPACE_WIDTH))
    .collect();

  let mut glyphs = BTreeMap::new();
  modern::add_spaces(spaces, selection, &mut glyphs)?;
  modern::add_bitmap(
    packs,
    ASCII,
    TEXT_HEIGHT,
    CELL_TOP / UNITS_PER_PIXEL,
    &ascii,
    selection,
    &mut glyphs,
  )?;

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

      if size == 0 || glyphs.contains_key(&character) || !selection.contains(codepoint) {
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
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(SourceFont {
    glyphs,
    strikeout_top: STRIKEOUT_TOP,
  })
}
