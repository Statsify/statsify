use std::path::PathBuf;

use image::RgbaImage;

use crate::Result;

pub struct Packs(Vec<PathBuf>);

impl Packs {
  pub fn new(roots: Vec<PathBuf>) -> Self {
    Self(roots)
  }

  pub fn find_all(&self, path: &str) -> Vec<PathBuf> {
    self
      .0
      .iter()
      .rev()
      .map(|root| root.join(path))
      .filter(|path| path.is_file())
      .collect()
  }

  pub fn find(&self, path: &str) -> Option<PathBuf> {
    self.find_all(path).into_iter().next()
  }

  pub fn require(&self, path: &str) -> Result<PathBuf> {
    self
      .find(path)
      .ok_or_else(|| format!("no pack has {path}").into())
  }

  pub fn image(&self, path: &str) -> Result<RgbaImage> {
    Ok(image::open(self.require(path)?)?.into_rgba8())
  }
}

pub fn resource_path(id: &str, folder: &str, extension: &str) -> String {
  let (namespace, path) = id.split_once(':').unwrap_or(("minecraft", id));
  format!("assets/{namespace}/{folder}{path}{extension}")
}
