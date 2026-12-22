use std::borrow::Cow;
use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::ops::RangeInclusive;

use image::{ImageFormat, ImageReader};
use indexmap::IndexMap;
use serde::de::DeserializeOwned;
use serde_json::Value;
use statsify_minecraft_font::Resources;
use statsify_minecraft_models::{strip_stray_commas, ModelSource};

use crate::{legacy, Error, Result};

/// Which version's names a pack's files follow: 1.8.9's, 1.13's or 1.21.4's.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Layout {
  Legacy,
  Flattened,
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
const SOUND_EXTENSION: &str = ".ogg";

pub struct Pack {
  name: String,
  layout: Layout,
  files: HashMap<String, Vec<u8>>,
}

impl Pack {
  pub fn from_zip(name: impl Into<String>, zip: &[u8]) -> Result<Self> {
    let mut archive = zip::ZipArchive::new(Cursor::new(zip))?;
    let mut entries = Vec::new();

    for index in 0..archive.len() {
      let mut file = archive.by_index(index)?;
      let path = file.name()?.into_owned();

      let is_pack_file = path.contains("assets/") || path.ends_with(META);

      if file.is_dir() || path.ends_with(SOUND_EXTENSION) || !is_pack_file {
        continue;
      }

      let mut bytes = Vec::new();
      file.read_to_end(&mut bytes)?;
      entries.push((path, bytes));
    }

    Self::from_files(name, entries)
  }

  #[cfg(not(target_arch = "wasm32"))]
  pub fn open(path: &std::path::Path) -> Result<Self> {
    let name = path
      .file_name()
      .map_or_else(|| path.to_string_lossy(), |name| name.to_string_lossy())
      .into_owned();

    if !path.is_dir() {
      return Self::from_zip(name, &std::fs::read(path)?);
    }

    let mut entries = Vec::new();
    let mut folders = vec![path.to_path_buf()];

    while let Some(folder) = folders.pop() {
      for entry in std::fs::read_dir(folder)? {
        let entry = entry?;
        let file = entry.path();

        if entry.file_type()?.is_dir() {
          folders.push(file);
          continue;
        }

        let relative = file.strip_prefix(path).unwrap_or(&file);
        let parts: Vec<_> = relative.iter().map(|part| part.to_string_lossy()).collect();
        entries.push((parts.join("/"), std::fs::read(&file)?));
      }
    }

    entries.sort_by(|(a, _), (b, _)| a.cmp(b));
    Self::from_files(name, entries)
  }

  pub fn from_files(name: impl Into<String>, entries: Vec<(String, Vec<u8>)>) -> Result<Self> {
    let name = name.into();

    let (root, meta) = match find_meta(&entries) {
      Some((root, file)) => (root, Some(parse_json(file, META)?)),
      None => ("", None),
    };

    // Later overlays replace files from earlier ones but keep their place in the order
    let mut sources = IndexMap::new();

    for folder in asset_folders(root, meta.as_ref()) {
      for (index, (path, _)) in entries.iter().enumerate() {
        if let Some(rest) = path.strip_prefix(&folder) {
          sources.insert(format!("assets/{rest}"), index);
        }
      }
    }

    let mut entries: Vec<_> = entries.into_iter().map(|(_, file)| Some(file)).collect();
    let files: Vec<_> = sources
      .into_iter()
      .filter_map(|(path, index)| Some((path, entries[index].take()?)))
      .collect();

    if files.is_empty() {
      return Err(Error::NoAssets(name));
    }

    let layout = detect_layout(meta.as_ref(), &files);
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

  pub(crate) fn layout(&self) -> Layout {
    self.layout
  }

  pub fn get(&self, path: &str) -> Option<&[u8]> {
    self.files.get(path).map(Vec::as_slice)
  }

  pub fn has(&self, path: &str) -> bool {
    self.files.contains_key(path)
  }

  fn paths(&self) -> impl Iterator<Item = &str> {
    self.files.keys().map(String::as_str)
  }
}

/// The pack's `pack.mcmeta` and the folder it's in, which can be a level down.
fn find_meta(entries: &[(String, Vec<u8>)]) -> Option<(&str, &[u8])> {
  let mut found: Option<(&str, &[u8])> = None;

  for (path, file) in entries {
    let Some(root) = path.strip_suffix(META) else {
      continue;
    };

    let is_folder = root.is_empty() || root.ends_with('/');
    let is_nearest = found.is_none_or(|(nearest, _)| root.len() < nearest.len());

    // A client jar has only its data packs' pack.mcmeta files, which have no assets beside them
    if is_folder && is_nearest && has_assets(entries, root) {
      found = Some((root, file));
    }
  }

  found
}

/// Whether a folder has assets of its own or in an overlay, a folder down.
fn has_assets(entries: &[(String, Vec<u8>)], root: &str) -> bool {
  entries.iter().any(|(path, _)| {
    let Some(path) = path.strip_prefix(root) else {
      return false;
    };

    match path.split_once('/') {
      Some(("assets", _)) => true,
      Some((folder, rest)) => !folder.is_empty() && rest.starts_with("assets/"),
      None => false,
    }
  })
}

/// The pack's own assets folder, then those of the overlays that apply.
fn asset_folders(root: &str, meta: Option<&Value>) -> Vec<String> {
  let mut folders = vec![format!("{root}assets/")];
  let overlays = meta.and_then(|meta| meta.pointer("/overlays/entries")?.as_array());

  for overlay in overlays.into_iter().flatten() {
    let directory = overlay.get("directory").and_then(Value::as_str);

    if let Some(directory) = directory.filter(|_| overlay_applies(overlay)) {
      folders.push(format!("{root}{directory}/assets/"));
    }
  }

  folders
}

/// A format value: a major alone takes `minor` as its minor.
fn parse_format(value: &Value, minor: f64) -> Option<Format> {
  match value {
    Value::Array(parts) => Some((
      parts.first()?.as_f64()?,
      parts.get(1).and_then(Value::as_f64).unwrap_or(minor),
    )),
    value => Some((value.as_f64()?, minor)),
  }
}

// A format without a minor is minor 0 as a lower bound and any minor as an upper one
fn format_range(min: &Value, max: &Value) -> Option<RangeInclusive<Format>> {
  Some(parse_format(min, 0.0)?..=parse_format(max, f64::INFINITY)?)
}

/// The formats an overlay is for, which older packs write as one number, a list or an object.
fn overlay_formats(overlay: &Value) -> Option<RangeInclusive<Format>> {
  if let (Some(min), Some(max)) = (overlay.get("min_format"), overlay.get("max_format")) {
    return format_range(min, max);
  }

  match overlay.get("formats")? {
    Value::Array(bounds) => format_range(bounds.first()?, bounds.last()?),
    Value::Object(bounds) => {
      format_range(bounds.get("min_inclusive")?, bounds.get("max_inclusive")?)
    }
    format => format_range(format, format),
  }
}

fn overlay_applies(overlay: &Value) -> bool {
  overlay_formats(overlay).is_some_and(|formats| formats.contains(&TARGET_FORMAT))
}

fn detect_layout(meta: Option<&Value>, files: &[(String, Vec<u8>)]) -> Layout {
  let pack = meta.and_then(|meta| meta.get("pack"));

  let format = match pack.and_then(|pack| pack.get("min_format")) {
    Some(min) => parse_format(min, 0.0).map(|(major, _)| major),
    None => pack
      .and_then(|pack| pack.get("pack_format"))
      .and_then(Value::as_f64),
  };

  let has = |folder: &str| files.iter().any(|(path, _)| path.starts_with(folder));

  match format {
    Some(format) if format >= MODERN_FORMAT => Layout::Modern,
    Some(format) if format >= FLATTENED_FORMAT => Layout::Flattened,
    Some(_) => Layout::Legacy,
    // Client jars have no pack.mcmeta
    None if has("assets/minecraft/items/") => Layout::Modern,
    None if has("assets/minecraft/textures/items/") => Layout::Legacy,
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

  /// Every pack's files, with a path once for each pack that has it.
  pub(crate) fn paths(&self) -> impl Iterator<Item = &str> {
    self.packs.iter().flat_map(Pack::paths)
  }

  /// The highest pack with any of these files.
  pub fn find_pack(&self, paths: &[&str]) -> Option<&Pack> {
    let has_any = |pack: &&Pack| paths.iter().any(|path| pack.has(path));
    self.packs.iter().rev().find(has_any)
  }

  pub fn get(&self, path: &str) -> Option<&[u8]> {
    self.packs.iter().rev().find_map(|pack| pack.get(path))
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

    let Some(file) = file else {
      return Ok(None);
    };

    let text = strip_stray_commas(&String::from_utf8_lossy(file));
    parse_json(text.as_bytes(), &meta).map(Some)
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

pub(crate) fn parse_json<T: DeserializeOwned>(file: &[u8], path: &str) -> Result<T> {
  let file = file.strip_prefix(b"\xef\xbb\xbf").unwrap_or(file);

  // The game replaces bytes that aren't UTF-8, such as an old pack's Latin-1 ©
  let text = String::from_utf8_lossy(file);

  serde_json::from_str(&text).map_err(|error| Error::InvalidJson {
    path: path.to_string(),
    reason: error.to_string(),
  })
}

pub(crate) fn png_size(file: &[u8], path: &str) -> Result<(u32, u32)> {
  ImageReader::with_format(Cursor::new(file), ImageFormat::Png)
    .into_dimensions()
    .map_err(|_| Error::InvalidPng(path.to_string()))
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
