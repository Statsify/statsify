use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::Path;

use serde::de::DeserializeOwned;
use serde_json::Value;
use statsify_minecraft_models::ModelSource;

use crate::{Error, Result};

const ASSETS: &str = "assets/";
const SOUND_EXTENSION: &str = ".ogg";

pub struct Pack {
  files: HashMap<String, Vec<u8>>,
}

impl Pack {
  pub fn from_zip(zip: &[u8]) -> Result<Self> {
    let mut archive = zip::ZipArchive::new(Cursor::new(zip))?;
    let mut files = HashMap::new();

    for index in 0..archive.len() {
      let mut file = archive.by_index(index)?;
      let path = file.name()?.into_owned();

      if file.is_dir() || !path.starts_with(ASSETS) || path.ends_with(SOUND_EXTENSION) {
        continue;
      }

      let mut bytes = Vec::new();
      file.read_to_end(&mut bytes)?;
      files.insert(path, bytes);
    }

    Ok(Self { files })
  }

  pub fn open(path: &Path) -> Result<Self> {
    if !path.is_dir() {
      return Self::from_zip(&std::fs::read(path)?);
    }

    let mut files = HashMap::new();
    let mut folders = vec![path.join(ASSETS)];

    while let Some(folder) = folders.pop() {
      for entry in std::fs::read_dir(folder)? {
        let entry = entry?;
        let file = entry.path();

        if entry.file_type()?.is_dir() {
          folders.push(file);
          continue;
        }

        let relative = file
          .strip_prefix(path)
          .expect("read_dir lists files under the pack");
        let parts: Vec<_> = relative.iter().map(|part| part.to_string_lossy()).collect();
        files.insert(parts.join("/"), std::fs::read(&file)?);
      }
    }

    Ok(Self { files })
  }

  fn paths(&self) -> impl Iterator<Item = &str> {
    self.files.keys().map(String::as_str)
  }

  fn get(&self, path: &str) -> Option<&[u8]> {
    self.files.get(path).map(Vec::as_slice)
  }
}

/// Packs layered as the game layers them, lowest priority first.
pub struct PackStack {
  packs: Vec<Pack>,
}

impl PackStack {
  pub fn new(packs: Vec<Pack>) -> Self {
    Self { packs }
  }

  pub fn get(&self, path: &str) -> Option<&[u8]> {
    self.packs.iter().rev().find_map(|pack| pack.get(path))
  }

  /// Every pack's files, with a path once for each pack that has it.
  pub(crate) fn paths(&self) -> impl Iterator<Item = &str> {
    self.packs.iter().flat_map(Pack::paths)
  }

  /// Every pack's copy of a file, lowest priority first.
  pub(crate) fn all<'a>(&'a self, path: &'a str) -> impl Iterator<Item = &'a [u8]> {
    self.packs.iter().filter_map(move |pack| pack.get(path))
  }

  pub fn json(&self, path: &str) -> Result<Option<Value>> {
    self
      .get(path)
      .map(|file| parse_json(file, path))
      .transpose()
  }

  /// A file and its `.mcmeta`, which has to come from the same pack.
  pub fn with_mcmeta(&self, path: &str) -> Result<Option<(&[u8], Option<Value>)>> {
    for pack in self.packs.iter().rev() {
      if let Some(file) = pack.get(path) {
        let meta = format!("{path}.mcmeta");
        let mcmeta = pack.get(&meta).map(|json| parse_json(json, &meta));

        return Ok(Some((file, mcmeta.transpose()?)));
      }
    }

    Ok(None)
  }
}

impl ModelSource for PackStack {
  fn model(&self, name: &str) -> Option<&[u8]> {
    self.get(&asset_path(name, "models", ".json"))
  }
}

pub(crate) fn parse_json<T: DeserializeOwned>(file: &[u8], path: &str) -> Result<T> {
  serde_json::from_slice(file).map_err(|error| Error::InvalidJson {
    path: path.to_string(),
    reason: error.to_string(),
  })
}

pub(crate) fn namespaced(id: &str) -> String {
  if id.contains(':') {
    id.to_string()
  } else {
    format!("minecraft:{id}")
  }
}

pub(crate) fn without_namespace(id: &str) -> &str {
  id.strip_prefix("minecraft:").unwrap_or(id)
}

pub(crate) fn split_id(id: &str) -> (&str, &str) {
  id.split_once(':').unwrap_or(("minecraft", id))
}

pub(crate) fn asset_path(id: &str, folder: &str, extension: &str) -> String {
  let (namespace, path) = split_id(id);
  format!("assets/{namespace}/{folder}/{path}{extension}")
}

/// The resource at a path, the reverse of [`asset_path`], if the path is in that folder.
pub(crate) fn resource_id(path: &str, folder: &str, extension: &str) -> Option<String> {
  let (namespace, rest) = path.strip_prefix(ASSETS)?.split_once('/')?;
  let name = rest
    .strip_prefix(folder)?
    .strip_prefix('/')?
    .strip_suffix(extension)?;

  Some(format!("{namespace}:{name}"))
}
