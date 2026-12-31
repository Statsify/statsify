use std::fs;
use std::path::PathBuf;

use crate::Result;

pub struct Packs<'a>(pub &'a [PathBuf]);

impl Packs<'_> {
  pub fn read(&self, path: &str) -> Result<Option<Vec<u8>>> {
    let mut files = self.0.iter().rev().map(|root| root.join(path));
    let file = files.find(|file| file.is_file());

    Ok(file.map(fs::read).transpose()?)
  }

  pub fn require(&self, path: &str) -> Result<Vec<u8>> {
    self
      .read(path)?
      .ok_or_else(|| format!("no pack has {path}").into())
  }
}
