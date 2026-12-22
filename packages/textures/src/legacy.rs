use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::pack::{asset_path, parse_json, png_size, without_namespace};
use crate::{Error, Result};

/// A pack's file, its path then its bytes.
type File = (String, Vec<u8>);

#[derive(Deserialize)]
#[serde(untagged)]
enum LegacyTexture {
  Renamed(String),
  /// A compass or clock strip, of which a slot shows the frame this far through it.
  Frame {
    texture: String,
    position: f64,
  },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MinecraftData {
  /// 1.8.9's texture names and their 26.3 ones, or null where 26.3 has none.
  legacy_textures: HashMap<String, Option<LegacyTexture>>,
  legacy_models: HashMap<String, String>,
  durability: HashMap<String, u32>,
  legacy_names: HashMap<String, String>,
}

static DATA: LazyLock<MinecraftData> = LazyLock::new(|| {
  serde_json::from_str(include_str!("../data/minecraft-data.json"))
    .expect("data/minecraft-data.json matches MinecraftData")
});

// 26.3's models can't draw 1.8's opaque banner masks or its upside-down chest sheets
const DROPPED: [&str; 3] = [
  "assets/minecraft/blockstates/",
  "assets/minecraft/textures/entity/banner/",
  "assets/minecraft/textures/entity/chest/",
];

const MODELS: &str = "assets/minecraft/models/";
const TEXTURES: &str = "assets/minecraft/textures/";
const COLOR_CODE_LEN: usize = '§'.len_utf8() + 1;

pub(crate) fn max_damage(id: &str) -> Option<u32> {
  DATA.durability.get(without_namespace(id)).copied()
}

/// An item's § color code and English name in 1.8.9, by its 26.3 id.
pub(crate) fn legacy_name(id: &str) -> Option<(&'static str, &'static str)> {
  DATA
    .legacy_names
    .get(without_namespace(id))
    .map(|name| name.split_at(COLOR_CODE_LEN))
}

pub(crate) fn upgrade(files: Vec<File>) -> Result<Vec<File>> {
  let mut upgraded = Vec::new();

  for (path, file) in files {
    if DROPPED.iter().any(|folder| path.starts_with(folder)) {
      continue;
    }

    if let Some(name) = resource_name(&path, MODELS, ".json") {
      if let Some(model) = upgrade_model(&file, &path)? {
        let target = DATA.legacy_models.get(name).map_or(name, String::as_str);
        upgraded.push((asset_path(target, "models", ".json"), model));
      }
    } else if let Some(name) = resource_name(&path, TEXTURES, ".png") {
      upgraded.extend(upgrade_texture(name, &path, file)?);
    } else if let Some(name) = resource_name(&path, TEXTURES, ".png.mcmeta") {
      upgraded.extend(upgrade_mcmeta(name, &path, file));
    } else {
      upgraded.push((path, file));
    }
  }

  Ok(upgraded)
}

fn resource_name<'a>(path: &'a str, folder: &str, extension: &str) -> Option<&'a str> {
  path.strip_prefix(folder)?.strip_suffix(extension)
}

fn upgrade_texture(name: &str, path: &str, file: Vec<u8>) -> Result<Vec<File>> {
  let files = match DATA.legacy_textures.get(name) {
    None => vec![(path.to_string(), file)],
    Some(None) => Vec::new(),
    Some(Some(LegacyTexture::Renamed(target))) => {
      vec![(asset_path(target, "textures", ".png"), file)]
    }
    Some(Some(LegacyTexture::Frame { texture, position })) => {
      let animation = still_animation(png_size(&file, path)?, *position);

      vec![
        (asset_path(texture, "textures", ".png"), file),
        (asset_path(texture, "textures", ".png.mcmeta"), animation),
      ]
    }
  };

  Ok(files)
}

fn upgrade_mcmeta(name: &str, path: &str, file: Vec<u8>) -> Option<File> {
  match DATA.legacy_textures.get(name) {
    None => Some((path.to_string(), file)),
    Some(Some(LegacyTexture::Renamed(target))) => {
      Some((asset_path(target, "textures", ".png.mcmeta"), file))
    }
    // A strip gets the one still_animation makes
    Some(Some(LegacyTexture::Frame { .. }) | None) => None,
  }
}

/// An `.mcmeta` that holds a strip on the frame this far through it.
fn still_animation((width, height): (u32, u32), position: f64) -> Vec<u8> {
  let frames = height.checked_div(width).unwrap_or(0).max(1);
  let frame = (position * f64::from(frames)).floor();

  json!({ "animation": { "frames": [frame] } })
    .to_string()
    .into_bytes()
}

fn upgrade_model(file: &[u8], path: &str) -> Result<Option<Vec<u8>>> {
  let invalid = |reason: &str| Error::InvalidJson {
    path: path.to_string(),
    reason: reason.to_string(),
  };

  let mut model: Value = parse_json(file, path)?;
  let object = model
    .as_object_mut()
    .ok_or_else(|| invalid("it isn't an object"))?;

  let parent = object
    .get("parent")
    .and_then(Value::as_str)
    .map(|parent| without_namespace(parent).to_string());

  // 26.3 draws chests, heads and banners in code
  if parent.as_deref() == Some("builtin/entity") {
    return Ok(None);
  }

  let textures = object.get("textures").and_then(Value::as_object);
  let mut renamed = Map::new();

  for (key, value) in textures.into_iter().flatten() {
    let value = value
      .as_str()
      .ok_or_else(|| invalid(&format!("texture {key} isn't a string")))?;

    let target = match DATA.legacy_textures.get(without_namespace(value)) {
      _ if value.starts_with('#') => value,
      None => value,
      Some(None) => return Ok(None),
      Some(Some(LegacyTexture::Renamed(target))) => target,
      Some(Some(LegacyTexture::Frame { texture, .. })) => texture,
    };

    renamed.insert(key.clone(), Value::String(target.to_string()));
  }

  if let Some(parent) = parent {
    let parent = DATA.legacy_models.get(&parent).unwrap_or(&parent);
    object.insert("parent".to_string(), Value::String(parent.clone()));
  }

  object.insert("textures".to_string(), Value::Object(renamed));
  Ok(Some(model.to_string().into_bytes()))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn renames_1_8_models_and_textures_into_26_3s_layout() {
    let file = |path: &str, bytes: &str| (path.to_string(), bytes.as_bytes().to_vec());

    let upgraded = upgrade(vec![
      file(
        "assets/minecraft/models/block/anvil.json",
        r##"{ "parent": "minecraft:block/block", "textures": { "body": "blocks/anvil_base",
          "particle": "#body" } }"##,
      ),
      file(
        "assets/minecraft/models/item/chest.json",
        r#"{ "parent": "builtin/entity" }"#,
      ),
      file("assets/minecraft/textures/blocks/anvil_base.png", ""),
      file("assets/minecraft/textures/entity/banner/base.png", ""),
      file("assets/minecraft/sounds.json", "{}"),
    ])
    .unwrap();

    let paths: Vec<_> = upgraded.iter().map(|(path, _)| path.as_str()).collect();
    assert_eq!(
      paths,
      [
        "assets/minecraft/models/legacy/block/anvil.json",
        "assets/minecraft/textures/block/anvil.png",
        "assets/minecraft/sounds.json",
      ]
    );

    let anvil: Value = serde_json::from_slice(&upgraded[0].1).unwrap();
    assert_eq!(
      anvil,
      json!({ "parent": "block/block", "textures": { "body": "block/anvil", "particle": "#body" } })
    );
  }
}
