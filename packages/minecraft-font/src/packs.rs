use std::borrow::Cow;
use std::fs;
use std::path::PathBuf;

use statsify_minecraft_font::{Resources, Result};

pub struct Packs(Vec<PathBuf>);

impl Packs {
  pub fn new(roots: Vec<PathBuf>) -> Self {
    Self(roots)
  }
}

impl Resources for Packs {
  fn read_all(&self, path: &str) -> Result<Vec<Cow<'_, [u8]>>> {
    self
      .0
      .iter()
      .rev()
      .map(|root| root.join(path))
      .filter(|path| path.is_file())
      .map(|path| Ok(Cow::Owned(fs::read(path)?)))
      .collect()
  }
}
