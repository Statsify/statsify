use std::collections::{BTreeMap, HashMap};

use serde::de::Error as _;
use serde::{Deserialize, Deserializer};

use crate::display::Display;
use crate::{finite, Error, Pack};

/// Face directions in the order 1.8 bakes them.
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

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Axis {
  X,
  Y,
  Z,
}

#[derive(Deserialize)]
pub(crate) struct ElementRotation {
  #[serde(deserialize_with = "finite")]
  pub origin: [f32; 3],
  pub axis: Axis,
  #[serde(deserialize_with = "angle")]
  pub angle: f32,
  #[serde(default)]
  pub rescale: bool,
}

#[derive(Deserialize)]
pub(crate) struct Face {
  #[serde(default, deserialize_with = "uv")]
  pub uv: Option<[f32; 4]>,
  pub texture: String,
  #[serde(default, rename = "rotation", deserialize_with = "quarter_turns")]
  pub quarter_turns: usize,
}

#[derive(Deserialize)]
pub(crate) struct Element {
  #[serde(deserialize_with = "finite")]
  pub from: [f32; 3],
  #[serde(deserialize_with = "finite")]
  pub to: [f32; 3],
  pub rotation: Option<ElementRotation>,
  // Faces bake in `Direction` order like 1.8's, whatever order the file lists them in
  pub faces: BTreeMap<Direction, Face>,
  // Items ignore shade, but 1.8 still rejects a model whose shade isn't a boolean
  #[serde(rename = "shade")]
  _shade: Option<bool>,
}

#[derive(Deserialize)]
struct ModelFile {
  parent: Option<String>,
  #[serde(default)]
  textures: HashMap<String, String>,
  #[serde(default)]
  elements: Vec<Element>,
  #[serde(default)]
  display: Display,
}

/// A model and its supplied parents, child first.
pub(crate) struct Model {
  chain: Vec<ModelFile>,
}

impl Model {
  pub(crate) fn load(pack: &Pack, name: &str) -> Result<Self, Error> {
    let mut names: Vec<String> = Vec::new();
    let mut chain = Vec::new();
    let mut next = Some(name.to_string());

    while let Some(name) = next {
      // A parent the pack doesn't supply (a vanilla or builtin model) ends the chain
      let Some(text) = pack.models.get(&name) else {
        if chain.is_empty() {
          return Err(Error::MissingModel(name));
        }

        break;
      };

      if names.contains(&name) {
        return Err(Error::InvalidModel {
          name,
          reason: "its parents loop".to_string(),
        });
      }

      let file = parse_model(text).map_err(|reason| Error::InvalidModel {
        name: name.clone(),
        reason,
      })?;

      next = file.parent.clone();
      names.push(name);
      chain.push(file);
    }

    Ok(Self { chain })
  }

  /// 1.8 takes the elements of the nearest model that has any.
  pub(crate) fn elements(&self) -> &[Element] {
    self
      .chain
      .iter()
      .map(|file| file.elements.as_slice())
      .find(|elements| !elements.is_empty())
      .unwrap_or_default()
  }

  pub(crate) fn display(&self) -> Display {
    self
      .chain
      .iter()
      .rev()
      .fold(Display::default(), |parent, file| file.display.or(parent))
  }

  /// Follows `#variable` references like 1.8, each lookup starting again from the child: a parent's
  /// `"particle": "#side"` takes the child's `side`. None for an undefined variable or a loop.
  pub(crate) fn resolve_texture(&self, reference: &str) -> Option<String> {
    let mut variable = reference.strip_prefix('#').unwrap_or(reference);
    let hops = self
      .chain
      .iter()
      .map(|file| file.textures.len())
      .sum::<usize>();

    for _ in 0..=hops {
      let value = self
        .chain
        .iter()
        .find_map(|file| file.textures.get(variable))?;

      match value.strip_prefix('#') {
        Some(next) => variable = next,
        None => return Some(strip_namespace(value).to_string()),
      }
    }

    None
  }
}

fn strip_namespace(name: &str) -> &str {
  name.strip_prefix("minecraft:").unwrap_or(name)
}

fn parse_model(text: &str) -> Result<ModelFile, String> {
  let mut file =
    ModelFile::deserialize(crate::parse_json(text)?).map_err(|error| error.to_string())?;

  // 1.8 reads an empty parent as none
  file.parent = file
    .parent
    .filter(|parent| !parent.is_empty())
    .map(|parent| strip_namespace(&parent).to_string());

  // 1.8 counts an empty list as no elements
  match (file.parent.is_some(), file.elements.is_empty()) {
    (false, true) => Err("it has neither a parent nor elements".to_string()),
    (true, false) => Err("it has both a parent and elements".to_string()),
    _ => Ok(file),
  }
}

fn angle<'de, D: Deserializer<'de>>(deserializer: D) -> Result<f32, D::Error> {
  match f32::deserialize(deserializer)? {
    angle if [0.0, 22.5, 45.0].contains(&angle.abs()) => Ok(angle),
    angle => Err(D::Error::custom(format!(
      "angle {angle} is not -45, -22.5, 0, 22.5 or 45"
    ))),
  }
}

fn quarter_turns<'de, D: Deserializer<'de>>(deserializer: D) -> Result<usize, D::Error> {
  match f64::deserialize(deserializer)? {
    0.0 => Ok(0),
    90.0 => Ok(1),
    180.0 => Ok(2),
    270.0 => Ok(3),
    rotation => Err(D::Error::custom(format!(
      "face rotation {rotation} is not 0, 90, 180 or 270"
    ))),
  }
}

fn uv<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<[f32; 4]>, D::Error> {
  finite(deserializer).map(Some)
}
