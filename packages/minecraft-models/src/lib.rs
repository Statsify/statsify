//! Bakes Minecraft 1.8 JSON models into meshes in blocks, centered on the origin as 1.8's item
//! renderer centers them before applying a [`Transform`].

mod bake;
mod display;
mod error;
mod model;

use std::collections::HashMap;

use serde_json::Value;

pub use bake::{bake_model, BakedModel, Submesh, Vertex};
pub use display::{Display, Transform};
pub use error::Error;

pub const UNITS_PER_BLOCK: f32 = 16.0;

/// Model files by path under `assets/minecraft/models` without the extension (`block/furnace`).
#[derive(Clone, Debug, Default)]
pub struct Pack {
  pub models: HashMap<String, String>,
}

fn parse_json(text: &str) -> Result<Value, String> {
  let value: Value = serde_json::from_str(text).map_err(|error| error.to_string())?;

  if !value.is_object() {
    return Err("the file is not a JSON object".to_string());
  }

  Ok(value)
}
