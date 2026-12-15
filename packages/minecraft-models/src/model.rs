use std::collections::{BTreeMap, HashMap};

use serde::de::Error as _;
use serde::{Deserialize, Deserializer};
use serde_json::{Map, Value};

use crate::display::{Display, GuiLight};
use crate::{finite, Error, ModelSource};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Version {
  Legacy,
  /// 26.3: rotations by any angle or by x, y and z, `builtin/generated` items, the `gui` display,
  /// `gui_light`, `{ "sprite": … }` textures and its default uvs.
  Modern,
}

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

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Axis {
  X,
  Y,
  Z,
}

pub(crate) enum Turn {
  Axis {
    axis: Axis,
    angle: f32,
    rescale: bool,
  },
  /// Degrees about x, y and z, applied as Rx · Ry · Rz.
  Euler([f32; 3]),
}

pub(crate) struct ElementRotation {
  pub origin: [f32; 3],
  pub turn: Turn,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct RawRotation {
  origin: Option<[f32; 3]>,
  axis: Option<Axis>,
  angle: Option<f32>,
  rescale: bool,
  x: f32,
  y: f32,
  z: f32,
}

#[derive(Deserialize)]
pub(crate) struct Face {
  #[serde(default, deserialize_with = "uv")]
  pub uv: Option<[f32; 4]>,
  pub texture: String,
  #[serde(default, rename = "rotation", deserialize_with = "quarter_turns")]
  pub quarter_turns: usize,
  #[serde(default, rename = "tintindex", deserialize_with = "integer")]
  pub tint_index: Option<i64>,
}

#[derive(Deserialize)]
pub(crate) struct Element {
  #[serde(deserialize_with = "finite")]
  pub from: [f32; 3],
  #[serde(deserialize_with = "finite")]
  pub to: [f32; 3],
  #[serde(rename = "rotation")]
  raw_rotation: Option<RawRotation>,
  #[serde(skip)]
  pub rotation: Option<ElementRotation>,
  // Faces bake in `Direction` order like 1.8's, whatever order the file lists them in
  pub faces: BTreeMap<Direction, Face>,
  pub shade: Option<bool>,
}

#[derive(Deserialize)]
struct RawModel {
  parent: Option<String>,
  #[serde(default)]
  textures: Map<String, Value>,
  elements: Option<Vec<Element>>,
  #[serde(default)]
  display: Display,
  gui_light: Option<Value>,
}

struct ModelFile {
  parent: Option<String>,
  textures: HashMap<String, String>,
  elements: Option<Vec<Element>>,
  display: Display,
  gui_light: Option<GuiLight>,
}

pub(crate) struct Model {
  version: Version,
  chain: Vec<ModelFile>,
  names: Vec<String>,
  generated: bool,
}

impl Model {
  pub(crate) fn load(
    models: &impl ModelSource,
    name: &str,
    version: Version,
  ) -> Result<Self, Error> {
    let mut names: Vec<String> = Vec::new();
    let mut chain = Vec::new();
    let mut generated = false;
    let mut next = Some(name.to_string());

    while let Some(name) = next {
      if version == Version::Modern && name == GENERATED {
        generated = true;
        break;
      }

      // In 1.8, a parent the pack doesn't supply (a vanilla or builtin model) ends the chain
      let Some(bytes) = models.model(&name) else {
        if chain.is_empty() || version == Version::Modern {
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

      let file = std::str::from_utf8(bytes)
        .map_err(|error| error.to_string())
        .and_then(|text| parse_model(text, version))
        .map_err(|reason| Error::InvalidModel {
          name: name.clone(),
          reason,
        })?;

      next = file.parent.clone();
      names.push(name);
      chain.push(file);
    }

    Ok(Self {
      version,
      chain,
      names,
      generated,
    })
  }

  pub(crate) fn names(&self) -> &[String] {
    &self.names
  }

  pub(crate) fn generated(&self) -> bool {
    self.generated
  }

  /// 1.8 takes the elements of the nearest model that has any, later versions those of the
  /// nearest that lists them, even as an empty list.
  pub(crate) fn elements(&self) -> &[Element] {
    self
      .chain
      .iter()
      .filter_map(|file| file.elements.as_deref())
      .find(|elements| self.version == Version::Modern || !elements.is_empty())
      .unwrap_or_default()
  }

  pub(crate) fn display(&self) -> Display {
    match self.version {
      Version::Legacy => self
        .chain
        .iter()
        .rev()
        .fold(Display::default(), |parent, file| file.display.or(parent)),
      Version::Modern => Display {
        gui: self.chain.iter().find_map(|file| file.display.gui),
        ..Display::default()
      },
    }
  }

  /// The index of the nearest model that sets the `gui` display.
  pub(crate) fn gui_from(&self) -> Option<usize> {
    self
      .chain
      .iter()
      .position(|file| file.display.gui.is_some())
  }

  pub(crate) fn gui_light(&self) -> GuiLight {
    self
      .chain
      .iter()
      .find_map(|file| file.gui_light)
      .unwrap_or_default()
  }

  /// Follows `#variable` references like 1.8, each lookup starting again from the child.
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

fn parse_model(text: &str, version: Version) -> Result<ModelFile, String> {
  let mut raw =
    RawModel::deserialize(crate::parse_json(text)?).map_err(|error| error.to_string())?;

  // 1.8 reads an empty parent as none
  let parent = raw
    .parent
    .filter(|parent| !parent.is_empty())
    .map(|parent| strip_namespace(&parent).to_string());

  for element in raw.elements.iter_mut().flatten() {
    element.rotation = element
      .raw_rotation
      .take()
      .map(|rotation| rotation.read(version))
      .transpose()?;
  }

  // 1.8 counts an empty list as no elements
  if version == Version::Legacy {
    match (
      parent.is_some(),
      raw.elements.as_ref().is_none_or(Vec::is_empty),
    ) {
      (false, true) => return Err("it has neither a parent nor elements".to_string()),
      (true, false) => return Err("it has both a parent and elements".to_string()),
      _ => {}
    }
  }

  let textures = raw
    .textures
    .into_iter()
    .map(|(variable, value)| {
      let sprite = match version {
        Version::Legacy => None,
        Version::Modern => value.get("sprite"),
      };

      let path = sprite
        .unwrap_or(&value)
        .as_str()
        .ok_or_else(|| format!("texture {variable} is not a string"))?
        .to_string();
      Ok((variable, path))
    })
    .collect::<Result<_, String>>()?;

  let gui_light = match (version, raw.gui_light) {
    (Version::Legacy, _) | (Version::Modern, None) => None,
    (Version::Modern, Some(light)) => match light.as_str() {
      Some("side") => Some(GuiLight::Side),
      Some("front") => Some(GuiLight::Front),
      _ => return Err(format!("unknown gui_light {light}")),
    },
  };

  let display = match version {
    Version::Legacy => Display {
      gui: None,
      ..raw.display
    },
    Version::Modern => Display {
      gui: raw.display.gui,
      ..Display::default()
    },
  };

  Ok(ModelFile {
    parent,
    textures,
    elements: raw.elements,
    display,
    gui_light,
  })
}

impl RawRotation {
  fn read(self, version: Version) -> Result<ElementRotation, String> {
    let euler = [self.x, self.y, self.z];
    let numbers = self.origin.into_iter().flatten().chain(self.angle);

    if !numbers.chain(euler).all(f32::is_finite) {
      return Err("a number is past f32's range".to_string());
    }

    let origin = match (version, self.origin) {
      (_, Some(origin)) => origin,
      (Version::Legacy, None) => return Err("origin is missing".to_string()),
      (Version::Modern, None) => [8.0; 3],
    };

    let turn = match (version, self.axis, self.angle) {
      // Later versions also turn by x, y and z, with no axis
      (Version::Modern, None, _) => Turn::Euler(euler),
      (Version::Legacy, None, _) => return Err("axis is missing".to_string()),
      (_, Some(_), None) => return Err("angle is missing".to_string()),
      (Version::Legacy, Some(_), Some(angle)) if ![0.0, 22.5, 45.0].contains(&angle.abs()) => {
        return Err(format!("angle {angle} is not -45, -22.5, 0, 22.5 or 45"));
      }
      (_, Some(axis), Some(angle)) => Turn::Axis {
        axis,
        angle,
        rescale: self.rescale,
      },
    };

    Ok(ElementRotation { origin, turn })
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

// A tintindex that isn't a whole number leaves the face untinted
fn integer<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<i64>, D::Error> {
  Ok(Value::deserialize(deserializer)?.as_i64())
}
