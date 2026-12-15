use cgmath::{Deg, Matrix4, Vector3};
use serde::de::Error as _;
use serde::{Deserialize, Deserializer};
use serde_json::{Map, Value};
use statsify_render_core::geometry::axis_angle;

use crate::{finite, UNITS_PER_BLOCK};

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
pub struct Display {
  #[serde(default, deserialize_with = "object")]
  pub thirdperson: Option<Transform>,
  #[serde(default, deserialize_with = "object")]
  pub head: Option<Transform>,
  /// Set with the modern rules only.
  #[serde(default, deserialize_with = "object")]
  pub gui: Option<Transform>,
}

impl Display {
  /// 1.8 takes each context from the nearest model in the parent chain that sets it to something
  /// other than the identity, compared after clamping.
  pub(crate) fn or(self, parent: Display) -> Display {
    let pick = |child: Option<Transform>, parent: Option<Transform>| match child {
      Some(transform) if !transform.is_identity() => child,
      _ => parent.or(child),
    };

    Display {
      thirdperson: pick(self.thirdperson, parent.thirdperson),
      head: pick(self.head, parent.head),
      ..Display::default()
    }
  }
}

/// How the GUI lights a model: from the side, shading each face by its angle, or flat.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum GuiLight {
  #[default]
  Side,
  Front,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
#[serde(default)]
pub struct Transform {
  /// Degrees about x, y and z.
  #[serde(deserialize_with = "finite")]
  pub rotation: [f32; 3],
  /// Sixteenths of a block.
  #[serde(deserialize_with = "finite")]
  pub translation: [f32; 3],
  #[serde(deserialize_with = "finite")]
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

impl Transform {
  /// The column-major matrix 1.8's item renderer applies, in block units.
  pub fn matrix(&self) -> [[f32; 4]; 4] {
    let [x, y, z] = self.rotation;
    let (translation, [sx, sy, sz]) = self.clamped();

    let rotation = axis_angle(Vector3::unit_y(), Deg(y))
      * axis_angle(Vector3::unit_x(), Deg(x))
      * axis_angle(Vector3::unit_z(), Deg(z));

    let matrix = Matrix4::from_translation(Vector3::from(translation))
      * Matrix4::from(rotation)
      * Matrix4::from_nonuniform_scale(sx, sy, sz);

    matrix.into()
  }

  /// Translation in blocks and scale, clamped as 1.8 clamps them when it reads a model.
  fn clamped(&self) -> ([f32; 3], [f32; 3]) {
    let translation = self
      .translation
      .map(|t| (t / UNITS_PER_BLOCK).clamp(-1.5, 1.5));
    let scale = self.scale.map(|s| s.clamp(-4.0, 4.0));
    (translation, scale)
  }

  fn is_identity(&self) -> bool {
    let (translation, scale) = self.clamped();
    self.rotation == [0.0; 3] && translation == [0.0; 3] && scale == [1.0; 3]
  }
}

// Derived structs also read a JSON array as their fields in order, which 1.8 rejects
fn object<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<Transform>, D::Error> {
  let entry = Map::deserialize(deserializer)?;
  Transform::deserialize(Value::Object(entry))
    .map(Some)
    .map_err(D::Error::custom)
}

#[cfg(test)]
mod tests {
  use cgmath::{Matrix4, Vector4};

  use super::*;

  fn apply(transform: &Transform, point: [f32; 3]) -> [f32; 3] {
    let [x, y, z] = point;
    let moved = Matrix4::from(transform.matrix()) * Vector4::new(x, y, z, 1.0);
    [moved.x, moved.y, moved.z]
  }

  fn assert_close(actual: [f32; 3], expected: [f32; 3]) {
    let close = actual
      .iter()
      .zip(expected)
      .all(|(a, e)| (a - e).abs() < 1e-4);
    assert!(close, "{actual:?} != {expected:?}");
  }

  #[test]
  fn display_matrix_scales_then_rotates_z_x_y_then_translates() {
    let transform = Transform {
      rotation: [90.0, 90.0, 0.0],
      translation: [8.0, 0.0, 0.0],
      scale: [2.0, 1.0, 1.0],
    };

    assert_close(apply(&transform, [1.0, 0.0, 0.0]), [0.5, 0.0, -2.0]);
    assert_close(apply(&transform, [0.0, 1.0, 0.0]), [1.5, 0.0, 0.0]);

    let clamped = Transform {
      translation: [40.0, -40.0, 0.0],
      scale: [9.0, 1.0, 1.0],
      ..Transform::default()
    };

    assert_close(apply(&clamped, [1.0, 0.0, 0.0]), [5.5, -1.5, 0.0]);
    let identity: [[f32; 4]; 4] = Matrix4::from_scale(1.0).into();
    assert_eq!(Transform::default().matrix(), identity);
  }
}
