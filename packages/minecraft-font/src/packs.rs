use std::borrow::Cow;
use std::fs;
use std::path::PathBuf;

use statsify_minecraft_font::{Resources, Result};

pub struct Packs(Vec<PathBuf>);

impl Packs {
  pub fn new(roots: Vec<PathBuf>) -> Self {
    Self(roots)
  }

  fn files(&self, path: &str) -> impl Iterator<Item = PathBuf> {
    self
      .0
      .iter()
      .rev()
      .map(move |root| root.join(path))
      .filter(|path| path.is_file())
  }
}

impl Resources for Packs {
  fn read_all(&self, path: &str) -> Result<Vec<Cow<'_, [u8]>>> {
    self
      .files(path)
      .map(|path| Ok(Cow::Owned(fs::read(path)?)))
      .collect()
  }

  fn read(&self, path: &str) -> Result<Option<Cow<'_, [u8]>>> {
    self
      .files(path)
      .next()
      .map(|path| Ok(Cow::Owned(fs::read(path)?)))
      .transpose()
  }
}
