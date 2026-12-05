mod glyph;
pub mod legacy;
pub mod modern;

use std::borrow::Cow;
use std::collections::BTreeMap;

pub use crate::glyph::{
  Bitmap, CELL_TOP, Glyph, SHEAR_ORIGIN, SHEAR_RUN_PER_RISE, UNITS_PER_PIXEL,
};

pub type Error = Box<dyn std::error::Error + Send + Sync>;
pub type Result<T> = std::result::Result<T, Error>;

pub struct SourceFont {
  pub glyphs: BTreeMap<char, Glyph>,
  pub strikeout_top: i32,
}

pub trait Resources {
  /// Every pack's copy of a path like `assets/minecraft/font/default.json`, highest priority first.
  fn read_all(&self, path: &str) -> Result<Vec<Cow<'_, [u8]>>>;

  fn read(&self, path: &str) -> Result<Option<Cow<'_, [u8]>>> {
    Ok(self.read_all(path)?.into_iter().next())
  }
}

fn require<'a>(resources: &'a dyn Resources, path: &str) -> Result<Cow<'a, [u8]>> {
  resources
    .read(path)?
    .ok_or_else(|| format!("no pack has {path}").into())
}
