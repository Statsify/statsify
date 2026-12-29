use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize};

use crate::{Error, ModelSource};

const GENERATED: &str = "builtin/generated";

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Direction {
  Down,
  Up,
  North,
  South,
  West,
  East,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Axis {
  X,
  Y,
  Z,
}

#[derive(Deserialize)]
#[serde(untagged)]
pub(crate) enum Turn {
  Axis {
    axis: Axis,
    angle: f32,
    #[serde(default)]
    rescale: bool,
  },
  /// Degrees about x, y and z, applied as Rx · Ry · Rz.
  Euler {
    #[serde(default)]
    x: f32,
    #[serde(default)]
    y: f32,
    #[serde(default)]
    z: f32,
  },
}

#[derive(Deserialize)]
pub(crate) struct ElementRotation {
  pub origin: [f32; 3],
  #[serde(flatten)]
  pub turn: Turn,
}

#[derive(Deserialize)]
pub(crate) struct Face {
  pub uv: Option<[f32; 4]>,
  pub texture: String,
  /// Degrees clockwise, in quarter turns.
  #[serde(default)]
  pub rotation: usize,
  #[serde(rename = "tintindex")]
  pub tint: Option<usize>,
}

#[derive(Deserialize)]
pub(crate) struct Element {
  pub from: [f32; 3],
  pub to: [f32; 3],
  pub rotation: Option<ElementRotation>,
  // Faces bake in `Direction` order like the game's, whatever order the file lists them in
  pub faces: BTreeMap<Direction, Face>,
  pub shade: Option<bool>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Texture {
  Path(String),
  Sprite { sprite: String },
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Transform {
  /// Degrees about x, y and z.
  pub rotation: [f32; 3],
  /// Sixteenths of a block.
  pub translation: [f32; 3],
  pub scale: [f32; 3],
}

impl Default for Transform {
  fn default() -> Self {
    Self {
      rotation: [0.0; 3],
      translation: [0.0; 3],
      scale: [1.0; 3],
    }
  }
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
pub struct Display {
  pub gui: Option<Transform>,
  /// Where 1.8 places a held item.
  pub thirdperson: Option<Transform>,
  pub head: Option<Transform>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GuiLight {
  #[default]
  Side,
  Front,
}

#[derive(Deserialize)]
struct ModelFile {
  parent: Option<String>,
  #[serde(default)]
  textures: HashMap<String, Texture>,
  #[serde(default)]
  elements: Vec<Element>,
  #[serde(default)]
  display: Display,
  gui_light: Option<GuiLight>,
}

/// A model and its parents, child first.
pub(crate) struct Model {
  chain: Vec<ModelFile>,
  pub generated: bool,
}

impl Model {
  pub(crate) fn load(models: &impl ModelSource, name: &str) -> Result<Self, Error> {
    let mut names: Vec<String> = Vec::new();
    let mut chain = Vec::new();
    let mut next = Some(name.to_string());

    while let Some(name) = next.take_if(|name| name != GENERATED) {
      let invalid = |reason: String| Error::InvalidModel {
        name: name.clone(),
        reason,
      };

      if names.contains(&name) {
        return Err(invalid("its parents loop".to_string()));
      }

      let json = models
        .model(&name)
        .ok_or_else(|| Error::MissingModel(name.clone()))?;

      let file: ModelFile =
        serde_json::from_slice(json).map_err(|error| invalid(error.to_string()))?;

      next = file.parent.as_deref().map(strip_namespace);
      names.push(name);
      chain.push(file);
    }

    Ok(Self {
      chain,
      generated: next.is_some(),
    })
  }

  pub(crate) fn elements(&self) -> &[Element] {
    self
      .chain
      .iter()
      .map(|file| file.elements.as_slice())
      .find(|elements| !elements.is_empty())
      .unwrap_or_default()
  }

  pub(crate) fn layers(&self) -> Vec<String> {
    (0..)
      .map_while(|layer| self.resolve_texture(&format!("layer{layer}")))
      .collect()
  }

  pub(crate) fn displays(&self) -> impl Iterator<Item = &Display> {
    self.chain.iter().map(|file| &file.display)
  }

  pub(crate) fn gui_light(&self) -> GuiLight {
    self
      .chain
      .iter()
      .find_map(|file| file.gui_light)
      .unwrap_or_default()
  }

  /// Follows `#variable` references, each lookup starting again from the child.
  pub(crate) fn resolve_texture(&self, reference: &str) -> Option<String> {
    let mut variable = reference.strip_prefix('#').unwrap_or(reference);
    let hops: usize = self.chain.iter().map(|file| file.textures.len()).sum();

    for _ in 0..=hops {
      let texture = self
        .chain
        .iter()
        .find_map(|file| file.textures.get(variable))?;

      let (Texture::Path(path) | Texture::Sprite { sprite: path }) = texture;

      match path.strip_prefix('#') {
        Some(next) => variable = next,
        None => return Some(strip_namespace(path)),
      }
    }

    None
  }
}

fn strip_namespace(name: &str) -> String {
  name.strip_prefix("minecraft:").unwrap_or(name).to_string()
}
