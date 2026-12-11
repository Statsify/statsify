//! 1.8.9's files under 26.3's names, so a 1.8.9 pack stacks over a 26.3 one.

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::pack::{asset_path, parse_json, png_size, without_namespace};
use crate::{Error, Result};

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
  /// 1.8.9's texture names and the 26.3 ones they become, or null for a texture 26.3 has no
  /// place for.
  legacy_textures: HashMap<String, Option<LegacyTexture>>,
  /// 1.8.9's models that would replace 26.3 models of the same name with different ones.
  legacy_models: HashMap<String, String>,
  durability: HashMap<String, u32>,
  legacy_names: HashMap<String, String>,
}

static DATA: LazyLock<MinecraftData> = LazyLock::new(|| {
  serde_json::from_str(include_str!("../data/minecraft-data.json"))
    .expect("data/minecraft-data.json matches MinecraftData")
});

// 1.8's banner patterns are opaque masks, where 26.3's use alpha
const DROPPED: [&str; 2] = [
  "assets/minecraft/blockstates/",
  "assets/minecraft/textures/entity/banner/",
];

const MODELS: &str = "assets/minecraft/models/";
const TEXTURES: &str = "assets/minecraft/textures/";

/// A durable item's most damage, by its 26.3 id.
pub fn max_damage(id: &str) -> Option<u32> {
  DATA.durability.get(without_namespace(id)).copied()
}

/// An item's English name in 1.8.9, with its § color, by its 26.3 id.
pub fn legacy_name(id: &str) -> Option<&'static str> {
  DATA
    .legacy_names
    .get(without_namespace(id))
    .map(String::as_str)
}

pub(crate) fn upgrade(files: Vec<(String, Vec<u8>)>) -> Result<Vec<(String, Vec<u8>)>> {
  let mut upgraded = Vec::new();

  for (path, file) in files {
    if DROPPED.iter().any(|folder| path.starts_with(folder)) {
      continue;
    }

    if let Some(name) = path
      .strip_prefix(MODELS)
      .and_then(|name| name.strip_suffix(".json"))
    {
      if let Some(model) = upgrade_model(&file, &path)? {
        let target = DATA.legacy_models.get(name).map_or(name, String::as_str);
        upgraded.push((asset_path(target, "models", ".json"), model));
      }

      continue;
    }

    let texture = path.strip_prefix(TEXTURES).and_then(|name| {
      let png = name.strip_suffix(".png").map(|name| (name, false));
      png.or_else(|| name.strip_suffix(".png.mcmeta").map(|name| (name, true)))
    });

    let Some((name, mcmeta)) = texture else {
      upgraded.push((path, file));
      continue;
    };

    let extension = if mcmeta { ".png.mcmeta" } else { ".png" };

    match DATA.legacy_textures.get(name) {
      None => upgraded.push((path, file)),
      Some(Some(LegacyTexture::Renamed(target))) => {
        upgraded.push((asset_path(target, "textures", extension), file));
      }
      // The strip's own mcmeta goes, since this one holds the frame a slot shows
      Some(Some(LegacyTexture::Frame { texture, position })) if !mcmeta => {
        let (width, height) = png_size(&file, &path)?;
        let frames = height.checked_div(width).unwrap_or(0).max(1);
        let frame = (position * f64::from(frames)).floor();
        let animation = json!({ "animation": { "frames": [frame] } }).to_string();

        upgraded.push((asset_path(texture, "textures", ".png"), file));
        upgraded.push((
          asset_path(texture, "textures", ".png.mcmeta"),
          animation.into_bytes(),
        ));
      }
      Some(_) => {}
    }
  }

  Ok(upgraded)
}

fn upgrade_model(file: &[u8], path: &str) -> Result<Option<Vec<u8>>> {
  let invalid = |reason: &str| Error::InvalidJson {
    path: path.to_string(),
    reason: reason.to_string(),
  };

  let mut model = parse_json(file, path)?;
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

  let mut renamed = Map::new();

  for (key, value) in object
    .get("textures")
    .and_then(Value::as_object)
    .into_iter()
    .flatten()
  {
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

    assert_eq!(max_damage("minecraft:bow"), Some(384));
  }
}
