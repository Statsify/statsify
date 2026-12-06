use std::collections::{BTreeMap, HashMap};
use std::io::{BufRead, BufReader, Cursor};

use serde::Deserialize;

use crate::glyph::{Bitmap, CELL_TOP, Glyph, UNITS_PER_PIXEL, units_per_texel};
use crate::{Resources, Result, SourceFont, require};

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

/// `font` is a font id like `minecraft:default`.
pub fn load(
  resources: &dyn Resources,
  font: &str,
  include: &dyn Fn(char) -> bool,
) -> Result<SourceFont> {
  let mut glyphs = BTreeMap::new();
  add_font(resources, font, include, &mut Vec::new(), &mut glyphs)?;
  Ok(SourceFont {
    glyphs,
    strikeout_top: STRIKEOUT_TOP,
  })
}

// `chain` holds only the fonts being expanded, so two branches can still share a font.
fn add_font(
  resources: &dyn Resources,
  id: &str,
  include: &dyn Fn(char) -> bool,
  chain: &mut Vec<String>,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let path = resource_path(id, "font/", ".json");

  if chain.contains(&path) {
    return Err(format!("{path} references itself through {}", chain.join(" -> ")).into());
  }

  let files = resources.read_all(&path)?;

  if files.is_empty() {
    return Err(format!("no pack has {path}").into());
  }

  chain.push(path.clone());

  for file in files {
    let definition: Definition =
      serde_json::from_slice(&file).map_err(|error| format!("{path}: {error}"))?;

    // Minecraft's font options (uniform, jp) are all off unless the player turns them on.
    let providers = definition
      .providers
      .into_iter()
      .filter(|provider| provider.filter.values().all(|on| !on));

    for provider in providers {
      match provider.kind {
        Kind::Reference { id } => add_font(resources, &id, include, chain, glyphs)?,
        Kind::Space { advances } => add_spaces(advances, include, glyphs)?,
        Kind::Bitmap {
          file,
          height,
          ascent,
          chars,
        } => add_bitmap(resources, &file, height, ascent, &chars, include, glyphs)?,
        Kind::Unihex {
          hex_file,
          size_overrides,
        } => add_unihex(resources, &hex_file, &size_overrides, include, glyphs)?,
      }
    }
  }

  chain.pop();

  Ok(())
}

fn resource_path(id: &str, folder: &str, extension: &str) -> String {
  let (namespace, path) = id.split_once(':').unwrap_or(("minecraft", id));
  format!("assets/{namespace}/{folder}{path}{extension}")
}

fn is_wanted(
  character: char,
  include: &dyn Fn(char) -> bool,
  glyphs: &BTreeMap<char, Glyph>,
) -> bool {
  include(character) && !glyphs.contains_key(&character)
}

pub(crate) fn add_spaces(
  advances: HashMap<String, f32>,
  include: &dyn Fn(char) -> bool,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  for (key, advance) in advances {
    let mut characters = key.chars();

    let (Some(character), None) = (characters.next(), characters.next()) else {
      return Err(format!("space advance key {key:?} must be one character").into());
    };

    if is_wanted(character, include, glyphs) {
      let glyph = Glyph {
        bitmap: Bitmap::default(),
        units_per_texel: UNITS_PER_PIXEL,
        top: 0,
        advance: (advance * UNITS_PER_PIXEL as f32).round() as i32,
        bold_offset: UNITS_PER_PIXEL,
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(())
}

pub(crate) fn add_bitmap(
  resources: &dyn Resources,
  file: &str,
  height: u32,
  ascent: i32,
  chars: &[String],
  include: &dyn Fn(char) -> bool,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let png = require(resources, &resource_path(file, "textures/", ""))?;
  let image = image::load_from_memory(&png)?.into_rgba8();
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
      if !is_wanted(character, include, glyphs) {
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
      };

      glyphs.insert(character, glyph);
    }
  }

  Ok(())
}

fn add_unihex(
  resources: &dyn Resources,
  hex_file: &str,
  overrides: &[SizeOverride],
  include: &dyn Fn(char) -> bool,
  glyphs: &mut BTreeMap<char, Glyph>,
) -> Result<()> {
  let mut archive = zip::ZipArchive::new(Cursor::new(require(
    resources,
    &resource_path(hex_file, "", ""),
  )?))?;
  let mut provided = BTreeMap::new();
  let mut buffer = String::new();

  for index in 0..archive.len() {
    let entry = archive.by_index(index)?;

    if !entry.name()?.ends_with(".hex") {
      continue;
    }

    let mut reader = BufReader::new(entry);

    loop {
      buffer.clear();

      if reader.read_line(&mut buffer)? == 0 {
        break;
      }

      let line = buffer.trim_end_matches(['\n', '\r']);

      if line.is_empty() {
        continue;
      }

      let (codepoint, bits) = line
        .split_once(':')
        .ok_or_else(|| format!("{hex_file}: bad line {line:?}"))?;
      let codepoint = u32::from_str_radix(codepoint, 16)?;

      let Some(character) =
        char::from_u32(codepoint).filter(|&character| is_wanted(character, include, glyphs))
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

  glyphs.extend(provided);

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
  use std::borrow::Cow;

  use super::*;

  struct Fonts(&'static [(&'static str, &'static str)]);

  impl Resources for Fonts {
    fn read_all(&self, path: &str) -> Result<Vec<Cow<'_, [u8]>>> {
      Ok(
        self
          .0
          .iter()
          .filter(|(font, _)| path == format!("assets/minecraft/font/{font}.json"))
          .map(|(_, json)| Cow::Borrowed(json.as_bytes()))
          .collect(),
      )
    }
  }

  #[test]
  fn loads_a_font_two_references_share() {
    let fonts = Fonts(&[
      (
        "main",
        r#"{"providers":[{"type":"reference","id":"a"},{"type":"reference","id":"b"}]}"#,
      ),
      ("a", r#"{"providers":[{"type":"reference","id":"space"}]}"#),
      ("b", r#"{"providers":[{"type":"reference","id":"space"}]}"#),
      (
        "space",
        r#"{"providers":[{"type":"space","advances":{" ":4}}]}"#,
      ),
    ]);

    assert!(
      load(&fonts, "main", &|_| true)
        .unwrap()
        .glyphs
        .contains_key(&' ')
    );
  }

  #[test]
  fn rejects_a_reference_loop() {
    let fonts = Fonts(&[
      ("a", r#"{"providers":[{"type":"reference","id":"b"}]}"#),
      (
        "b",
        r#"{"providers":[{"type":"reference","id":"minecraft:a"}]}"#,
      ),
    ]);

    let error = load(&fonts, "a", &|_| true).err().unwrap().to_string();
    assert!(error.starts_with("assets/minecraft/font/a.json references itself"));
  }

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
