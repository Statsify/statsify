use std::collections::{BTreeMap, HashMap};
use std::fs::{self, File};
use std::io::Read;

use serde::Deserialize;

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::packs::{Packs, resource_path};
use crate::subsets::Selection;
use crate::{Result, SourceFont};

const UNIHEX_ROWS: usize = 16;
const UNIHEX_UNITS_PER_TEXEL: i32 = UNITS_PER_PIXEL / 2;
const STRIKEOUT_TOP: i32 = 7 * UNITS_PER_PIXEL / 2;

#[derive(Deserialize)]
struct Definition {
  providers: Vec<Provider>,
}

#[derive(Deserialize)]
struct Provider {
  #[serde(default)]
  filter: HashMap<String, bool>,
  #[serde(flatten)]
  kind: Kind,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Kind {
  Reference {
    id: String,
  },
  Space {
    advances: HashMap<String, f32>,
  },
  Bitmap {
    file: String,
    #[serde(default = "default_height")]
    height: u32,
    ascent: i32,
    chars: Vec<String>,
  },
  Unihex {
    hex_file: String,
    #[serde(default)]
    size_overrides: Vec<SizeOverride>,
  },
}

#[derive(Deserialize)]
struct SizeOverride {
  from: char,
  to: char,
  left: u32,
  right: u32,
}

fn default_height() -> u32 {
  8
}

pub fn load(packs: &Packs, font: &str, selection: &Selection) -> Result<SourceFont> {
  let mut glyphs = BTreeMap::new();
  add_font(packs, font, selection, &mut glyphs)?;
  Ok(SourceFont {
    glyphs,
    strikeout_top: STRIKEOUT_TOP,
  })
}

fn add_font(
  packs: &Packs,
  id: &str,
  selection: &Selection,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let path = resource_path(id, "font/", ".json");
  let files = packs.find_all(&path);

  if files.is_empty() {
    return Err(format!("no pack has {path}").into());
  }

  for file in files {
    let definition: Definition = serde_json::from_slice(&fs::read(&file)?)
      .map_err(|error| format!("{}: {error}", file.display()))?;

    // Minecraft's font options (uniform, jp) are all off unless the player turns them on.
    let providers = definition
      .providers
      .into_iter()
      .filter(|provider| provider.filter.values().all(|on| !on));

    for provider in providers {
      match provider.kind {
        Kind::Reference { id } => add_font(packs, &id, selection, glyphs)?,
        Kind::Space { advances } => add_spaces(advances, selection, glyphs)?,
        Kind::Bitmap {
          file,
          height,
          ascent,
          chars,
        } => add_bitmap(packs, &file, height, ascent, &chars, selection, glyphs)?,
        Kind::Unihex {
          hex_file,
          size_overrides,
        } => add_unihex(packs, &hex_file, &size_overrides, selection, glyphs)?,
      }
    }
  }

  Ok(())
}

fn is_wanted(character: char, selection: &Selection, glyphs: &BTreeMap<char, Glyph>) -> bool {
  character != '\0' && selection.contains(character as u32) && !glyphs.contains_key(&character)
}

fn add_spaces(
  advances: HashMap<String, f32>,
  selection: &Selection,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  for (key, advance) in advances {
    let mut characters = key.chars();

    let (Some(character), None) = (characters.next(), characters.next()) else {
      return Err(format!("space advance key {key:?} must be one character").into());
    };

    if is_wanted(character, selection, glyphs) {
      let glyph = Glyph {
        bitmap: Bitmap::empty(),
        units_per_texel: UNITS_PER_PIXEL,
        top: 0,
        advance: (advance * UNITS_PER_PIXEL as f32).round() as i32,
        bold_offset: UNITS_PER_PIXEL,
        bold_advance: UNITS_PER_PIXEL,
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(())
}

fn add_bitmap(
  packs: &Packs,
  file: &str,
  height: u32,
  ascent: i32,
  chars: &[String],
  selection: &Selection,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let image = packs.image(&resource_path(file, "textures/", ""))?;
  let rows = chars
    .iter()
    .map(|row| row.chars().collect::<Vec<_>>())
    .collect::<Vec<_>>();
  let columns = rows.first().map_or(0, Vec::len);

  if columns == 0 || rows.iter().any(|row| row.len() != columns) {
    return Err(format!("{file}: every chars row needs the same nonzero length").into());
  }

  let cell_width = image.width() / columns as u32;
  let cell_height = image.height() / rows.len() as u32;
  let texel = units_per_texel(cell_height, height)?;
  let scale = height as f32 / cell_height as f32;
  let is_ink = |x: u32, y: u32| image.get_pixel(x, y)[3] != 0;

  for (row, line) in rows.iter().enumerate() {
    for (column, &character) in line.iter().enumerate() {
      if !is_wanted(character, selection, glyphs) {
        continue;
      }

      let (x, y) = (column as u32 * cell_width, row as u32 * cell_height);

      let width = (0..cell_width)
        .rev()
        .find(|&dx| (0..cell_height).any(|dy| is_ink(x + dx, y + dy)))
        .map_or(0, |dx| dx + 1);

      let bitmap = Bitmap::from_fn(width as usize, cell_height as usize, |dx, dy| {
        is_ink(x + dx as u32, y + dy as u32)
      });
      let advance = ((0.5 + f64::from(width as f32 * scale)) as i32 + 1) * UNITS_PER_PIXEL;

      let glyph = Glyph {
        bitmap,
        units_per_texel: texel,
        top: ascent * UNITS_PER_PIXEL,
        advance,
        bold_offset: UNITS_PER_PIXEL,
        bold_advance: UNITS_PER_PIXEL,
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(())
}

fn add_unihex(
  packs: &Packs,
  hex_file: &str,
  overrides: &[SizeOverride],
  selection: &Selection,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let mut archive = zip::ZipArchive::new(File::open(
    packs.require(&resource_path(hex_file, "", ""))?,
  )?)?;
  let mut provided = BTreeMap::new();
  let mut contents = String::new();

  for index in 0..archive.len() {
    let mut entry = archive.by_index(index)?;

    if !entry.name()?.ends_with(".hex") {
      continue;
    }

    contents.clear();
    entry.read_to_string(&mut contents)?;

    for line in contents.lines().filter(|line| !line.is_empty()) {
      let (codepoint, bits) = line
        .split_once(':')
        .ok_or_else(|| format!("{hex_file}: bad line {line:?}"))?;
      let codepoint = u32::from_str_radix(codepoint, 16)?;

      let Some(character) =
        char::from_u32(codepoint).filter(|&character| is_wanted(character, selection, glyphs))
      else {
        continue;
      };

      let size = overrides
        .iter()
        .find(|size| (size.from..=size.to).contains(&character));
      provided.insert(
        character,
        unihex_glyph(bits, size).map_err(|error| format!("{hex_file} {line:?}: {error}"))?,
      );
    }
  }

  for (character, glyph) in provided {
    glyphs.entry(character).or_insert(glyph);
  }

  Ok(())
}

fn unihex_glyph(bits: &str, size: Option<&SizeOverride>) -> Result<Glyph> {
  if !matches!(bits.len(), 32 | 64 | 96 | 128) {
    return Err(
      format!(
        "{} hex digits is not 8, 16, 24 or 32 pixels wide",
        bits.len()
      )
      .into(),
    );
  }

  let digits_per_row = bits.len() / UNIHEX_ROWS;
  let bit_width = digits_per_row as u32 * 4;

  let rows = (0..UNIHEX_ROWS)
    .map(|row| u32::from_str_radix(&bits[row * digits_per_row..(row + 1) * digits_per_row], 16))
    .collect::<std::result::Result<Vec<_>, _>>()?;

  let is_ink =
    |column: u32, row: usize| column < bit_width && rows[row] >> (bit_width - 1 - column) & 1 == 1;
  let (left, right) = size.map_or_else(
    || ink_columns(&rows, bit_width),
    |size| (size.left, size.right),
  );

  let bitmap = Bitmap::from_fn((right - left + 1) as usize, UNIHEX_ROWS, |x, y| {
    is_ink(left + x as u32, y)
  });

  Ok(Glyph {
    bitmap,
    units_per_texel: UNIHEX_UNITS_PER_TEXEL,
    top: CELL_TOP,
    advance: ((right - left + 1) as i32 / 2 + 1) * UNITS_PER_PIXEL,
    bold_offset: UNIHEX_UNITS_PER_TEXEL,
    bold_advance: UNIHEX_UNITS_PER_TEXEL,
  })
}

// Matches Minecraft, which treats a blank glyph as one column wider than its grid.
fn ink_columns(rows: &[u32], bit_width: u32) -> (u32, u32) {
  let mask = rows.iter().fold(0, |mask, row| mask | row);

  if mask == 0 {
    return (0, bit_width);
  }

  (
    bit_width - 1 - mask.ilog2(),
    bit_width - 1 - mask.trailing_zeros(),
  )
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn measures_unihex_ink() {
    assert_eq!(ink_columns(&[0b0011_0100], 8), (2, 5));
    assert_eq!(ink_columns(&[0x8000, 0x0001], 16), (0, 15));
    assert_eq!(ink_columns(&[0, 0], 8), (0, 8));
  }

  #[test]
  fn sizes_unihex_advances_like_minecraft() {
    assert_eq!(
      unihex_glyph(&"3C".repeat(16), None).unwrap().advance,
      3 * UNITS_PER_PIXEL
    );
    assert_eq!(
      unihex_glyph(&"0".repeat(32), None).unwrap().advance,
      5 * UNITS_PER_PIXEL
    );
  }
}
