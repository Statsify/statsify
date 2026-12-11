use std::borrow::Cow;
use std::collections::HashMap;
use std::io::{Cursor, Read};

use image::{ImageFormat, ImageReader};
use serde_json::Value;
use statsify_minecraft_font::Resources;
use statsify_minecraft_models::ModelSource;

use crate::{legacy, Error, Result};

/// Which version's names a pack's files follow.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layout {
  /// 1.8.9.
  Legacy,
  /// 1.13 to 1.21.3.
  Flattened,
  /// 1.21.4 and later, which have item model definitions.
  Modern,
}

/// A pack format, major then minor.
type Format = (f64, f64);

// 26.3's pack format picks which of a pack's overlays apply
const TARGET_FORMAT: Format = (97.0, 1.0);

// Item model definitions arrived in format 46 (1.21.4) and flattened names in format 4 (1.13)
const MODERN_FORMAT: f64 = 46.0;
const FLATTENED_FORMAT: f64 = 4.0;

const META: &str = "pack.mcmeta";

pub struct Pack {
  name: String,
  layout: Layout,
  files: HashMap<String, Vec<u8>>,
}

impl Pack {
  /// Reads a zip or jar, keeping only its assets and pack.mcmeta files.
  pub fn from_zip(name: impl Into<String>, zip: &[u8]) -> Result<Self> {
    let mut archive = zip::ZipArchive::new(Cursor::new(zip))?;
    let mut entries = Vec::new();

    for index in 0..archive.len() {
      let mut file = archive.by_index(index)?;
      let path = file.name()?.into_owned();

      if file.is_dir() || !(path.contains("assets/") || path.ends_with(META)) {
        continue;
      }

      let mut bytes = Vec::new();
      file.read_to_end(&mut bytes)?;
      entries.push((path, bytes));
    }

    Self::from_files(name, entries)
  }

  /// Reads a folder or a zip or jar file.
  #[cfg(not(target_arch = "wasm32"))]
  pub fn open(path: &std::path::Path) -> Result<Self> {
    let name = path
      .file_name()
      .map_or_else(|| path.to_string_lossy(), |name| name.to_string_lossy())
      .into_owned();

    if !path.is_dir() {
      return Self::from_zip(name, &std::fs::read(path)?);
    }

    let mut paths = Vec::new();
    let mut folders = vec![path.to_path_buf()];

    while let Some(folder) = folders.pop() {
      for entry in std::fs::read_dir(folder)? {
        let entry = entry?;

        if entry.file_type()?.is_dir() {
          folders.push(entry.path());
        } else {
          paths.push(entry.path());
        }
      }
    }

    let mut entries = paths
      .into_iter()
      .map(|file| {
        let relative = file.strip_prefix(path).unwrap_or(&file);
        let parts: Vec<_> = relative.iter().map(|part| part.to_string_lossy()).collect();
        Ok((parts.join("/"), std::fs::read(&file)?))
      })
      .collect::<Result<Vec<_>>>()?;

    entries.sort_by(|(a, _), (b, _)| a.cmp(b));
    Self::from_files(name, entries)
  }

  /// Reads a pack from its files, keyed by their paths in the zip or folder in its order.
  pub fn from_files(name: impl Into<String>, entries: Vec<(String, Vec<u8>)>) -> Result<Self> {
    let name = name.into();

    // pack.mcmeta can sit a folder down, and client jars only have their data packs'
    let meta = entries
      .iter()
      .filter_map(|(path, file)| Some((path.strip_suffix(META)?, file)))
      .filter(|(root, _)| root.is_empty() || root.ends_with('/'))
      // A pack can keep all its assets in overlays, a folder down
      .filter(|(root, _)| {
        entries
          .iter()
          .any(|(path, _)| path.strip_prefix(root).is_some_and(holds_assets))
      })
      .min_by_key(|(root, _)| root.len());

    let root = meta.map_or_else(String::new, |(root, _)| root.to_string());
    let meta = meta.map(|(_, file)| parse_json(file, META)).transpose()?;

    let overlays = meta
      .as_ref()
      .and_then(|meta| meta.get("overlays")?.get("entries")?.as_array())
      .into_iter()
      .flatten()
      .filter(|entry| overlay_applies(entry))
      .filter_map(|entry| entry.get("directory")?.as_str());

    let directories: Vec<String> = std::iter::once(String::new())
      .chain(overlays.map(|directory| format!("{directory}/")))
      .collect();

    // Later overlays replace files from earlier ones but keep their place in the order
    let mut order: Vec<String> = Vec::new();
    let mut sources: HashMap<String, usize> = HashMap::new();

    for directory in &directories {
      let prefix = format!("{root}{directory}assets/");

      for (index, (path, _)) in entries.iter().enumerate() {
        let Some(rest) = path.strip_prefix(&prefix) else {
          continue;
        };

        let target = format!("assets/{rest}");

        if sources.insert(target.clone(), index).is_none() {
          order.push(target);
        }
      }
    }

    if order.is_empty() {
      return Err(Error::NoAssets(name));
    }

    let layout = detect_layout(meta.as_ref(), &order);
    let mut entries: Vec<Option<Vec<u8>>> =
      entries.into_iter().map(|(_, file)| Some(file)).collect();

    let files: Vec<(String, Vec<u8>)> = order
      .into_iter()
      .filter_map(|path| {
        let file = entries[sources[&path]].take()?;
        Some((path, file))
      })
      .collect();

    let files = match layout {
      Layout::Legacy => legacy::upgrade(files)?,
      Layout::Flattened | Layout::Modern => files,
    };

    Ok(Self {
      name,
      layout,
      files: files.into_iter().collect(),
    })
  }

  pub fn name(&self) -> &str {
    &self.name
  }

  pub fn layout(&self) -> Layout {
    self.layout
  }

  pub fn get(&self, path: &str) -> Option<&[u8]> {
    self.files.get(path).map(Vec::as_slice)
  }

  pub fn has(&self, path: &str) -> bool {
    self.files.contains_key(path)
  }

  pub fn paths(&self) -> impl Iterator<Item = &str> {
    self.files.keys().map(String::as_str)
  }
}

fn holds_assets(path: &str) -> bool {
  let below = path
    .split_once('/')
    .filter(|(folder, _)| !folder.is_empty())
    .is_some_and(|(_, rest)| rest.starts_with("assets/"));

  below || path.starts_with("assets/")
}

/// A format value: a major alone takes `minor` as its minor.
fn format_of(value: &Value, minor: f64) -> Option<Format> {
  match value {
    Value::Array(parts) => Some((
      parts.first()?.as_f64()?,
      parts.get(1).and_then(Value::as_f64).unwrap_or(minor),
    )),
    value => Some((value.as_f64()?, minor)),
  }
}

fn compare(a: Format, b: Format) -> std::cmp::Ordering {
  a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1))
}

// A format without a minor is minor 0 as a lower bound and any minor as an upper one
fn overlay_applies(entry: &Value) -> bool {
  let bounds = match (entry.get("min_format"), entry.get("max_format")) {
    (Some(min), Some(max)) => format_of(min, 0.0).zip(format_of(max, f64::INFINITY)),
    _ => match entry.get("formats") {
      Some(Value::Array(range)) => range.first().and_then(Value::as_f64).map(|min| {
        let max = range.get(1).and_then(Value::as_f64).unwrap_or(min);
        ((min, 0.0), (max, f64::INFINITY))
      }),
      Some(Value::Object(range)) => range
        .get("min_inclusive")
        .and_then(Value::as_f64)
        .zip(range.get("max_inclusive").and_then(Value::as_f64))
        .map(|(min, max)| ((min, 0.0), (max, f64::INFINITY))),
      Some(format) => format
        .as_f64()
        .map(|format| ((format, 0.0), (format, f64::INFINITY))),
      None => None,
    },
  };

  bounds.is_some_and(|(min, max)| {
    compare(min, TARGET_FORMAT).is_le() && compare(TARGET_FORMAT, max).is_le()
  })
}

fn detect_layout(meta: Option<&Value>, paths: &[String]) -> Layout {
  let pack = meta.and_then(|meta| meta.get("pack"));

  let format = match pack.and_then(|pack| pack.get("min_format")) {
    Some(min) => format_of(min, 0.0).map(|(major, _)| major),
    None => pack
      .and_then(|pack| pack.get("pack_format"))
      .and_then(Value::as_f64),
  };

  match format {
    Some(format) if format >= MODERN_FORMAT => Layout::Modern,
    Some(format) if format >= FLATTENED_FORMAT => Layout::Flattened,
    Some(_) => Layout::Legacy,
    // Client jars have no pack.mcmeta
    None
      if paths
        .iter()
        .any(|path| path.starts_with("assets/minecraft/items/")) =>
    {
      Layout::Modern
    }
    None
      if paths
        .iter()
        .any(|path| path.starts_with("assets/minecraft/textures/items/")) =>
    {
      Layout::Legacy
    }
    None => Layout::Flattened,
  }
}

/// Packs layered as the game layers them, lowest priority first.
pub struct PackStack {
  packs: Vec<Pack>,
}

impl PackStack {
  pub fn new(packs: Vec<Pack>) -> Result<Self> {
    if !packs.iter().any(|pack| pack.layout == Layout::Modern) {
      let names: Vec<_> = packs.iter().map(Pack::name).collect();
      return Err(Error::NoModernPack(names.join(", ")));
    }

    Ok(Self { packs })
  }

  pub fn packs(&self) -> &[Pack] {
    &self.packs
  }

  /// The pack a file comes from, the last that has it.
  pub fn pack_of(&self, path: &str) -> Option<&Pack> {
    self.packs.iter().rev().find(|pack| pack.has(path))
  }

  pub fn get(&self, path: &str) -> Option<&[u8]> {
    self.pack_of(path)?.get(path)
  }

  pub fn json(&self, path: &str) -> Result<Option<Value>> {
    self
      .get(path)
      .map(|file| parse_json(file, path))
      .transpose()
  }

  /// A file's `.mcmeta`, from the pack the file comes from or one above it, as the game reads it.
  pub fn mcmeta(&self, path: &str) -> Result<Option<Value>> {
    let Some(source) = self.packs.iter().rposition(|pack| pack.has(path)) else {
      return Ok(None);
    };

    let meta = format!("{path}.mcmeta");
    let file = self.packs[source..]
      .iter()
      .rev()
      .find_map(|pack| pack.get(&meta));

    file.map(|file| parse_json(file, &meta)).transpose()
  }
}

impl ModelSource for PackStack {
  fn model(&self, name: &str) -> Option<&[u8]> {
    self.get(&asset_path(name, "models", ".json"))
  }
}

impl Resources for PackStack {
  fn read_all(&self, path: &str) -> statsify_minecraft_font::Result<Vec<Cow<'_, [u8]>>> {
    let files = self.packs.iter().rev().filter_map(|pack| pack.get(path));
    Ok(files.map(Cow::Borrowed).collect())
  }
}

pub(crate) fn parse_json(file: &[u8], path: &str) -> Result<Value> {
  let file = file.strip_prefix(b"\xef\xbb\xbf").unwrap_or(file);

  serde_json::from_slice(file).map_err(|error| Error::InvalidJson {
    path: path.to_string(),
    reason: error.to_string(),
  })
}

/// A PNG's size, read from its header without decoding it.
pub(crate) fn png_size(file: &[u8], path: &str) -> Result<(u32, u32)> {
  ImageReader::with_format(Cursor::new(file), ImageFormat::Png)
    .into_dimensions()
    .map_err(|_| Error::InvalidPng(path.to_string()))
}

pub fn namespaced(id: &str) -> String {
  if id.contains(':') {
    id.to_string()
  } else {
    format!("minecraft:{id}")
  }
}

pub fn without_namespace(id: &str) -> &str {
  id.strip_prefix("minecraft:").unwrap_or(id)
}

/// The path of a namespaced resource: `minecraft:block/stone`, `textures` and `.png` give
/// `assets/minecraft/textures/block/stone.png`.
pub fn asset_path(id: &str, folder: &str, extension: &str) -> String {
  let (namespace, path) = id.split_once(':').unwrap_or(("minecraft", id));
  format!("assets/{namespace}/{folder}/{path}{extension}")
}

/// The resource at a path, the reverse of [`asset_path`], if the path is in that folder.
pub(crate) fn resource_id(path: &str, folder: &str, extension: &str) -> Option<String> {
  let (namespace, rest) = path.strip_prefix("assets/")?.split_once('/')?;
  let name = rest
    .strip_prefix(folder)?
    .strip_prefix('/')?
    .strip_suffix(extension)?;

  Some(format!("{namespace}:{name}"))
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn applies_an_overlay_whose_upper_format_leaves_off_the_minor_to_every_minor() {
    let applies = |entry: Value| overlay_applies(&entry);

    assert!(applies(json!({ "formats": 97 })));
    assert!(applies(json!({ "formats": [96, 97] })));
    assert!(applies(
      json!({ "formats": { "min_inclusive": 90, "max_inclusive": 97 } })
    ));
    assert!(applies(json!({ "min_format": 97, "max_format": 97 })));
    assert!(applies(json!({ "min_format": [97], "max_format": [97] })));
    assert!(!applies(json!({ "min_format": 96, "max_format": [97, 0] })));
    assert!(!applies(json!({ "min_format": [97, 2], "max_format": 98 })));
    assert!(!applies(json!({ "directory": "overlay" })));
  }

  #[test]
  fn finds_assets_inside_a_folder_overlays_or_beside_a_jars_data_packs() {
    let meta = br#"{ "pack": { "pack_format": 97 } }"#.to_vec();
    let file = |path: &str, bytes: &[u8]| (path.to_string(), bytes.to_vec());
    let paths = |pack: &Pack| pack.files.keys().cloned().collect::<Vec<_>>();
    let stone = "assets/minecraft/items/stone.json";

    let folder = Pack::from_files(
      "folder",
      vec![
        file("pack/pack.mcmeta", &meta),
        file(&format!("pack/{stone}"), b"{}"),
      ],
    )
    .unwrap();
    assert_eq!(paths(&folder), [stone]);

    let overlaid = br#"{
      "pack": { "pack_format": 97 },
      "overlays": { "entries": [{ "formats": [97], "directory": "v97" }] }
    }"#;
    let overlays = Pack::from_files(
      "overlays",
      vec![
        file("pack.mcmeta", overlaid),
        file(&format!("v97/{stone}"), b"{}"),
      ],
    )
    .unwrap();
    assert_eq!(paths(&overlays), [stone]);

    let jar = Pack::from_files(
      "jar",
      vec![
        file("data/minecraft/datapacks/extra/pack.mcmeta", &meta),
        file(stone, b"{}"),
      ],
    )
    .unwrap();
    assert_eq!(
      (jar.layout, paths(&jar)),
      (Layout::Modern, vec![stone.to_string()])
    );
  }
}
