use std::collections::HashMap;

use serde_json::Value;

use crate::display::{Display, GuiLight, Transform};
use crate::{Error, ModelSource};

/// Which game's rules read and bake a model.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Version {
  /// 1.8.
  Legacy,
  /// 26.3: rotations by any angle or by x, y and z, `builtin/generated` items, the `gui` display,
  /// `gui_light`, `{ "sprite": … }` textures and its default uvs.
  Modern,
}

const GENERATED: &str = "builtin/generated";

/// Face directions in the order 1.8 bakes them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Direction {
  Down,
  Up,
  North,
  South,
  West,
  East,
}

impl Direction {
  fn from_name(name: &str) -> Option<Self> {
    Some(match name {
      "down" => Self::Down,
      "up" => Self::Up,
      "north" => Self::North,
      "south" => Self::South,
      "west" => Self::West,
      "east" => Self::East,
      _ => return None,
    })
  }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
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

pub(crate) struct Face {
  pub direction: Direction,
  pub uv: Option<[f32; 4]>,
  pub texture: String,
  pub quarter_turns: usize,
  pub tint_index: Option<i64>,
}

pub(crate) struct Element {
  pub from: [f32; 3],
  pub to: [f32; 3],
  pub rotation: Option<ElementRotation>,
  pub faces: Vec<Face>,
  pub shade: bool,
}

struct ModelFile {
  parent: Option<String>,
  textures: HashMap<String, String>,
  elements: Option<Vec<Element>>,
  display: Display,
  gui_light: Option<GuiLight>,
}

/// A model and its supplied parents, child first.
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

  /// Follows `#variable` references the way 1.8 does: each lookup starts again from the child, so a
  /// parent's `"particle": "#side"` picks up the child's `side`. None for an undefined variable or a loop.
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
  let root = crate::parse_json(text)?;

  // 1.8 reads an empty parent as none
  let parent = optional(&root, "parent", Value::as_str)?
    .filter(|parent| !parent.is_empty())
    .map(|parent| strip_namespace(parent).to_string());

  let textures = match root.get("textures") {
    None => HashMap::new(),
    Some(textures) => textures
      .as_object()
      .ok_or("textures is not an object")?
      .iter()
      .map(|(variable, value)| {
        let sprite = match version {
          Version::Legacy => None,
          Version::Modern => value.get("sprite"),
        };

        let path = sprite
          .unwrap_or(value)
          .as_str()
          .ok_or_else(|| format!("texture {variable} is not a string"))?;
        Ok((variable.clone(), path.to_string()))
      })
      .collect::<Result<_, String>>()?,
  };

  let elements = match root.get("elements") {
    None => None,
    Some(elements) => Some(
      elements
        .as_array()
        .ok_or("elements is not an array")?
        .iter()
        .map(|element| parse_element(element, version))
        .collect::<Result<Vec<_>, String>>()?,
    ),
  };

  // 1.8 counts an empty list as no elements
  if version == Version::Legacy {
    match (
      parent.is_some(),
      elements.as_ref().is_none_or(Vec::is_empty),
    ) {
      (false, true) => return Err("it has neither a parent nor elements".to_string()),
      (true, false) => return Err("it has both a parent and elements".to_string()),
      _ => {}
    }
  }

  let gui_light = match version {
    Version::Legacy => None,
    Version::Modern => match optional(&root, "gui_light", Value::as_str)? {
      None => None,
      Some("side") => Some(GuiLight::Side),
      Some("front") => Some(GuiLight::Front),
      Some(light) => return Err(format!("unknown gui_light {light}")),
    },
  };

  let mut display = Display::default();

  if let Some(contexts) = root.get("display") {
    for (context, value) in contexts.as_object().ok_or("display is not an object")? {
      let slot = match (version, context.as_str()) {
        (Version::Legacy, "thirdperson") => &mut display.thirdperson,
        (Version::Legacy, "head") => &mut display.head,
        (Version::Modern, "gui") => &mut display.gui,
        _ => continue,
      };

      if !value.is_object() {
        return Err(format!("display {context} is not an object"));
      }

      let defaults = Transform::default();

      *slot = Some(Transform {
        rotation: optional(value, "rotation", floats)?.unwrap_or(defaults.rotation),
        translation: optional(value, "translation", floats)?.unwrap_or(defaults.translation),
        scale: optional(value, "scale", floats)?.unwrap_or(defaults.scale),
      });
    }
  }

  Ok(ModelFile {
    parent,
    textures,
    elements,
    display,
    gui_light,
  })
}

fn parse_rotation(rotation: &Value, version: Version) -> Result<ElementRotation, String> {
  let origin = match version {
    Version::Legacy => required(rotation, "origin", floats)?,
    Version::Modern => optional(rotation, "origin", floats)?.unwrap_or([8.0; 3]),
  };

  // Later versions also turn by x, y and z, with no axis
  if version == Version::Modern && rotation.get("axis").is_none() {
    let [x, y, z] = ["x", "y", "z"].map(|axis| optional(rotation, axis, float));

    return Ok(ElementRotation {
      origin,
      turn: Turn::Euler([x?, y?, z?].map(|angle| angle.unwrap_or(0.0))),
    });
  }

  let axis = match required(rotation, "axis", Value::as_str)? {
    "x" => Axis::X,
    "y" => Axis::Y,
    "z" => Axis::Z,
    axis => return Err(format!("unknown rotation axis {axis}")),
  };

  let angle = match (version, required(rotation, "angle", float)?) {
    (Version::Legacy, angle) if ![0.0, 22.5, 45.0].contains(&angle.abs()) => {
      return Err(format!("angle {angle} is not -45, -22.5, 0, 22.5 or 45"));
    }
    (_, angle) => angle,
  };

  Ok(ElementRotation {
    origin,
    turn: Turn::Axis {
      axis,
      angle,
      rescale: optional(rotation, "rescale", Value::as_bool)?.unwrap_or(false),
    },
  })
}

fn parse_element(element: &Value, version: Version) -> Result<Element, String> {
  let from = required(element, "from", floats)?;
  let to = required(element, "to", floats)?;

  let rotation = element
    .get("rotation")
    .map(|rotation| parse_rotation(rotation, version))
    .transpose()?;

  let mut faces = Vec::new();

  for (name, face) in required(element, "faces", Value::as_object)? {
    let direction = Direction::from_name(name).ok_or_else(|| format!("unknown face {name}"))?;

    let quarter_turns = match optional(face, "rotation", Value::as_f64)?.unwrap_or(0.0) {
      0.0 => 0,
      90.0 => 1,
      180.0 => 2,
      270.0 => 3,
      rotation => return Err(format!("face rotation {rotation} is not 0, 90, 180 or 270")),
    };

    faces.push(Face {
      direction,
      uv: optional(face, "uv", floats)?,
      texture: required(face, "texture", Value::as_str)?.to_string(),
      quarter_turns,
      tint_index: face.get("tintindex").and_then(Value::as_i64),
    });
  }

  // 1.8 bakes faces in direction order, whatever order the file lists them in
  faces.sort_by_key(|face| face.direction as usize);

  Ok(Element {
    from,
    to,
    rotation,
    faces,
    shade: optional(element, "shade", Value::as_bool)?.unwrap_or(true),
  })
}

fn floats<const N: usize>(value: &Value) -> Option<[f32; N]> {
  let items = value.as_array()?;

  if items.len() != N {
    return None;
  }

  let mut out = [0.0; N];

  for (slot, item) in out.iter_mut().zip(items) {
    *slot = float(item)?;
  }

  Some(out)
}

fn float(value: &Value) -> Option<f32> {
  // serde_json rejects numbers past f64's range, but one past f32's turns into infinity here
  let number = value.as_f64()? as f32;
  number.is_finite().then_some(number)
}

fn optional<'a, T>(
  object: &'a Value,
  key: &str,
  read: impl Fn(&'a Value) -> Option<T>,
) -> Result<Option<T>, String> {
  object
    .get(key)
    .map(|value| read(value).ok_or_else(|| format!("{key} is invalid")))
    .transpose()
}

fn required<'a, T>(
  object: &'a Value,
  key: &str,
  read: impl Fn(&'a Value) -> Option<T>,
) -> Result<T, String> {
  optional(object, key, read)?.ok_or_else(|| format!("{key} is missing"))
}
