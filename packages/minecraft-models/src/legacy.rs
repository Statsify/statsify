//! The rules 1.8 reads models by, where they differ from 26.3's.

use std::collections::HashMap;

use cgmath::{Deg, Matrix4, Quaternion, Rotation3};

use crate::bake::{bake_elements, Quad};
use crate::model::{Direction, Display, Element, Model, Transform};
use crate::{Error, ModelSource};

pub const UNITS_PER_BLOCK: f32 = 16.0;

/// A 1.8 pack's files by path under `assets/minecraft/models` or `textures` without the extension,
/// with a texture's `.mcmeta` under the texture's name.
#[derive(Default)]
pub struct Pack {
  pub models: HashMap<String, String>,
  pub textures: HashMap<String, Vec<u8>>,
  pub mcmeta: HashMap<String, String>,
}

impl ModelSource for Pack {
  // In 1.8 a parent the pack doesn't supply, a vanilla or builtin model, adds nothing
  fn model(&self, name: &str) -> Option<&[u8]> {
    Some(
      self
        .models
        .get(name)
        .map_or("{}", String::as_str)
        .as_bytes(),
    )
  }
}

pub struct BakedModel {
  pub quads: Vec<Quad>,
  pub textures: Vec<String>,
  pub display: Display,
}

pub fn bake_model(pack: &Pack, name: &str) -> Result<BakedModel, Error> {
  if !pack.models.contains_key(name) {
    return Err(Error::MissingModel(name.to_string()));
  }

  let model = Model::load(pack, name)?;
  let (quads, textures) = bake_elements(&model, default_uv);

  // 1.8 takes each context from the nearest model that changes it, not the nearest that sets it
  let nearest = |context: fn(&Display) -> Option<Transform>| {
    model
      .displays()
      .filter_map(context)
      .find(|transform| *transform != Transform::default())
  };

  Ok(BakedModel {
    quads,
    textures,
    display: Display {
      thirdperson: nearest(|display| display.thirdperson),
      head: nearest(|display| display.head),
      ..Display::default()
    },
  })
}

fn default_uv(direction: Direction, element: &Element) -> [f64; 4] {
  let [x0, y0, z0] = element.from.map(f64::from);
  let [x1, y1, z1] = element.to.map(f64::from);

  match direction {
    Direction::Down | Direction::Up => [x0, z0, x1, z1],
    Direction::North | Direction::South => [x0, 16.0 - y1, x1, 16.0 - y0],
    Direction::West | Direction::East => [z0, 16.0 - y1, z1, 16.0 - y0],
  }
}

impl Transform {
  /// The matrix 1.8's item renderer applies, in block units, with the limits it puts on a model's
  /// translation and scale.
  pub fn matrix(&self) -> Matrix4<f32> {
    let [x, y, z] = self.rotation.map(Deg);
    let [sx, sy, sz] = self.scale.map(|scale| scale.clamp(-4.0, 4.0));

    let translation = self
      .translation
      .map(|units| (units / UNITS_PER_BLOCK).clamp(-1.5, 1.5));

    let rotation =
      Quaternion::from_angle_y(y) * Quaternion::from_angle_x(x) * Quaternion::from_angle_z(z);

    Matrix4::from_translation(translation.into())
      * Matrix4::from(rotation)
      * Matrix4::from_nonuniform_scale(sx, sy, sz)
  }
}

#[cfg(test)]
mod tests {
  use cgmath::{assert_relative_eq, Point3, Transform as _};

  use super::*;

  #[test]
  fn scales_then_rotates_z_x_y_then_translates() {
    let transform = Transform {
      rotation: [90.0, 90.0, 0.0],
      translation: [8.0, 0.0, 0.0],
      scale: [2.0, 1.0, 1.0],
    };

    let clamped = Transform {
      translation: [40.0, -40.0, 0.0],
      scale: [9.0, 1.0, 1.0],
      ..Transform::default()
    };

    for (transform, point, placed) in [
      (transform, [1.0, 0.0, 0.0], [0.5, 0.0, -2.0]),
      (transform, [0.0, 1.0, 0.0], [1.5, 0.0, 0.0]),
      (clamped, [1.0, 0.0, 0.0], [5.5, -1.5, 0.0]),
    ] {
      let actual = transform.matrix().transform_point(Point3::from(point));
      assert_relative_eq!(actual, Point3::from(placed), epsilon = 1e-4);
    }
  }

  #[test]
  fn reads_display_from_the_nearest_model_that_changes_it() {
    let models = [
      (
        "item/child",
        r#"{ "parent": "item/base", "display": { "head": {}, "thirdperson": { "scale": [2, 2, 2] } } }"#,
      ),
      (
        "item/base",
        r#"{ "parent": "block/vanilla", "display": {
          "head": { "scale": [3, 3, 3] }, "thirdperson": { "scale": [4, 4, 4] }
        } }"#,
      ),
    ];

    let pack = Pack {
      models: models
        .map(|(name, json)| (name.to_string(), json.to_string()))
        .into(),
      ..Pack::default()
    };

    let display = bake_model(&pack, "item/child").unwrap().display;

    assert_eq!(display.head.unwrap().scale, [3.0; 3]);
    assert_eq!(display.thirdperson.unwrap().scale, [2.0; 3]);
  }
}
