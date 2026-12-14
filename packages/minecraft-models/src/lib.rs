//! Bakes 1.8 JSON models into block-unit meshes centered on the origin, and reads models with
//! 1.8's or 26.3's rules into faces for drawing items.

mod animation;
mod bake;
mod display;
mod error;
mod model;
mod texture;

use std::collections::HashMap;

use serde_json::Value;

pub use animation::Animation;
pub use bake::{bake_model, bake_quads, BakedModel, ModelQuads, Quad, Submesh};
pub use display::{Display, GuiLight, Transform};
pub use error::Error;
pub use model::Version;
pub use texture::{load_texture, Texture};

pub const UNITS_PER_BLOCK: f32 = 16.0;

/// The highest alpha 1.8's item alpha test at 0.1 hides.
pub const ALPHA_CUTOFF: u8 = 25;

/// Pack files by path under `assets/minecraft/models` or `textures` without the extension, with a
/// texture's `.mcmeta` under the texture's name.
#[derive(Clone, Debug, Default)]
pub struct Pack {
  pub models: HashMap<String, String>,
  pub textures: HashMap<String, Vec<u8>>,
  pub mcmeta: HashMap<String, String>,
}

/// Model files by the names models give their parents, with `minecraft:` left off: `block/furnace`,
/// `pack:item/dagger`.
pub trait ModelSource {
  fn model(&self, name: &str) -> Option<&[u8]>;
}

impl ModelSource for Pack {
  fn model(&self, name: &str) -> Option<&[u8]> {
    self.models.get(name).map(String::as_bytes)
  }
}

fn parse_json(text: &str) -> Result<Value, String> {
  let value: Value = serde_json::from_str(text).map_err(|error| error.to_string())?;

  if !value.is_object() {
    return Err("the file is not a JSON object".to_string());
  }

  Ok(value)
}
