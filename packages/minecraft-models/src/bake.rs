use std::f64::consts::PI;

use cgmath::{BaseFloat, Deg, ElementWise, Matrix3, SquareMatrix, Vector3, Zero};
use statsify_render_core::geometry::{axis_angle, sin_cos};

use crate::display::{Display, GuiLight};
use crate::model::{Axis, Direction, Element, ElementRotation, Model, Turn, Version};
use crate::{Error, ModelSource, Pack, UNITS_PER_BLOCK};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Vertex {
  pub position: [f32; 3],
  pub uv: [f32; 2],
  pub normal: [f32; 3],
}

/// The faces of a model that sample one texture.
#[derive(Clone, Debug, PartialEq)]
pub struct Submesh {
  /// Texture name as the pack keys it, such as `blocks/stone`.
  pub texture: String,
  pub vertices: Vec<Vertex>,
  pub indices: Vec<u32>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct BakedModel {
  pub submeshes: Vec<Submesh>,
  pub display: Display,
}

/// One face of an element. 1.8's rules place it in f32 as 1.8 does, the modern ones in f64.
#[derive(Clone, Debug, PartialEq)]
pub struct Quad {
  /// Texture name as the pack keys it, such as `blocks/stone`.
  pub texture: String,
  /// Corners in model units, 0 to 16 across the block, turned with their element.
  pub corners: [[f64; 3]; 4],
  pub uvs: [[f64; 2]; 4],
  pub normal: [f64; 3],
  pub tint_index: Option<i64>,
  pub shade: bool,
}

/// A model's faces in element order, with the rest of what an item needs to draw it.
#[derive(Clone, Debug, PartialEq)]
pub struct ModelQuads {
  pub quads: Vec<Quad>,
  pub display: Display,
  pub gui_light: GuiLight,
  /// Whether the parents end at `builtin/generated`, which draws `layers` flat instead of
  /// elements. Modern rules only.
  pub generated: bool,
  /// The textures of `layer0`, `layer1` and on, up to the first one missing, when generated.
  pub layers: Vec<String>,
  /// The model and the parents it read, child first.
  pub chain: Vec<String>,
  /// The index in `chain` of the model whose `gui` display applies.
  pub gui_from: Option<usize>,
}

// The side of the element a corner sits on, as an index into [from, to]
const W: usize = 0;
const E: usize = 1;
const D: usize = 0;
const U: usize = 1;
const N: usize = 0;
const S: usize = 1;

// 1.8's corner order for each face, in `Direction` order. Every face winds counter-clockwise seen
// from outside, starting at the top left of its texture.
const CORNERS: [[[usize; 3]; 4]; 6] = [
  [[W, D, S], [W, D, N], [E, D, N], [E, D, S]],
  [[W, U, N], [W, U, S], [E, U, S], [E, U, N]],
  [[E, U, N], [E, D, N], [W, D, N], [W, U, N]],
  [[W, U, S], [W, D, S], [E, D, S], [E, U, S]],
  [[W, U, N], [W, D, N], [W, D, S], [W, U, S]],
  [[E, U, S], [E, D, S], [E, D, N], [E, U, N]],
];

const NORMALS: [[f32; 3]; 6] = [
  [0.0, -1.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, -1.0],
  [0.0, 0.0, 1.0],
  [-1.0, 0.0, 0.0],
  [1.0, 0.0, 0.0],
];

/// Bakes a model and its supplied parents into one submesh per texture, with 1.8's rules.
pub fn bake_model(pack: &Pack, name: &str) -> Result<BakedModel, Error> {
  let model = bake_quads(pack, name, Version::Legacy)?;
  let mut submeshes: Vec<Submesh> = Vec::new();

  for quad in model.quads {
    let existing = submeshes.iter().position(|s| s.texture == quad.texture);

    let index = existing.unwrap_or_else(|| {
      submeshes.push(Submesh {
        texture: quad.texture,
        vertices: Vec::new(),
        indices: Vec::new(),
      });

      submeshes.len() - 1
    });

    let submesh = &mut submeshes[index];
    let base = submesh.vertices.len() as u32;

    // 1.8's quads hold f32 values, so these narrow exactly
    for (corner, uv) in quad.corners.into_iter().zip(quad.uvs) {
      let corner = Vector3::from(corner.map(|c| c as f32));
      let position = corner / UNITS_PER_BLOCK - Vector3::new(0.5, 0.5, 0.5);

      submesh.vertices.push(Vertex {
        position: position.into(),
        uv: uv.map(|c| c as f32),
        normal: quad.normal.map(|c| c as f32),
      });
    }

    submesh.indices.extend([0, 1, 2, 0, 2, 3].map(|i| base + i));
  }

  Ok(BakedModel {
    submeshes,
    display: model.display,
  })
}

/// Reads a model and its parents with one version's rules and places each face.
pub fn bake_quads(
  models: &impl ModelSource,
  name: &str,
  version: Version,
) -> Result<ModelQuads, Error> {
  let model = Model::load(models, name, version)?;
  let generated = model.generated();
  let elements = if generated { &[] } else { model.elements() };
  let mut quads = Vec::new();

  for element in elements {
    let rotation = BakedRotation::new(element.rotation.as_ref(), version);
    let bounds = [element.from, element.to];

    for face in &element.faces {
      // 1.8 draws an undefined variable with its missing-texture checker; skip the face instead
      let Some(texture) = model.resolve_texture(&face.texture) else {
        continue;
      };

      let direction = face.direction as usize;
      let uv = match face.uv {
        Some(uv) => uv.map(f64::from),
        None => default_uv(face.direction, element, version),
      };
      let [u0, v0, u1, v1] = uv.map(|c| c / 16.0);

      let corners = CORNERS[direction]
        .map(|sides| rotation.place(std::array::from_fn(|axis| bounds[sides[axis]][axis])));

      let uvs = std::array::from_fn(|corner| match (corner + face.quarter_turns) % 4 {
        0 => [u0, v0],
        1 => [u0, v1],
        2 => [u1, v1],
        _ => [u1, v0],
      });

      quads.push(Quad {
        texture,
        corners,
        uvs,
        normal: rotation.turn(NORMALS[direction]),
        tint_index: face.tint_index,
        shade: element.shade,
      });
    }
  }

  let layers = if generated {
    (0..)
      .map_while(|layer| {
        model
          .resolve_texture(&format!("layer{layer}"))
          .filter(|texture| !texture.is_empty())
      })
      .collect()
  } else {
    Vec::new()
  };

  Ok(ModelQuads {
    quads,
    display: model.display(),
    gui_light: model.gui_light(),
    generated,
    layers,
    chain: model.names().to_vec(),
    gui_from: model.gui_from(),
  })
}

/// A face's default uv, in model units. Later versions changed down, north and east.
fn default_uv(direction: Direction, element: &Element, version: Version) -> [f64; 4] {
  if version == Version::Legacy {
    let [x0, y0, z0] = element.from;
    let [x1, y1, z1] = element.to;

    let uv = match direction {
      Direction::Down | Direction::Up => [x0, z0, x1, z1],
      Direction::North | Direction::South => [x0, 16.0 - y1, x1, 16.0 - y0],
      Direction::West | Direction::East => [z0, 16.0 - y1, z1, 16.0 - y0],
    };

    return uv.map(f64::from);
  }

  let [x0, y0, z0] = element.from.map(f64::from);
  let [x1, y1, z1] = element.to.map(f64::from);

  match direction {
    Direction::Down => [x0, 16.0 - z1, x1, 16.0 - z0],
    Direction::Up => [x0, z0, x1, z1],
    Direction::North => [16.0 - x1, 16.0 - y1, 16.0 - x0, 16.0 - y0],
    Direction::South => [x0, 16.0 - y1, x1, 16.0 - y0],
    Direction::West => [z0, 16.0 - y1, z1, 16.0 - y0],
    Direction::East => [16.0 - z1, 16.0 - y1, 16.0 - z0, 16.0 - y0],
  }
}

fn turn(axis: Axis, degrees: f32) -> Matrix3<f64> {
  let (s, c) = (f64::from(degrees) * PI / 180.0).sin_cos();

  match axis {
    Axis::X => Matrix3::new(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c),
    Axis::Y => Matrix3::new(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c),
    Axis::Z => Matrix3::new(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0),
  }
}

/// Turns about an origin, then stretches back out across the turn.
struct Placement<S> {
  matrix: Matrix3<S>,
  origin: Vector3<S>,
  scale: Vector3<S>,
}

impl<S: BaseFloat> Placement<S> {
  fn identity() -> Self {
    Self {
      matrix: Matrix3::identity(),
      origin: Vector3::zero(),
      scale: Vector3::new(S::one(), S::one(), S::one()),
    }
  }

  fn stretched(axis: Axis, stretch: S) -> Vector3<S> {
    match axis {
      Axis::X => Vector3::new(S::one(), stretch, stretch),
      Axis::Y => Vector3::new(stretch, S::one(), stretch),
      Axis::Z => Vector3::new(stretch, stretch, S::one()),
    }
  }

  fn apply(&self, point: Vector3<S>) -> Vector3<S> {
    (self.matrix * (point - self.origin)).mul_element_wise(self.scale) + self.origin
  }
}

impl Placement<f32> {
  fn legacy(rotation: &ElementRotation) -> Self {
    // 1.8's rules only read turns about one axis
    let Turn::Axis {
      axis,
      angle,
      rescale,
    } = rotation.turn
    else {
      return Self::identity();
    };

    let unit = match axis {
      Axis::X => Vector3::unit_x(),
      Axis::Y => Vector3::unit_y(),
      Axis::Z => Vector3::unit_z(),
    };

    // `rescale` stretches the two axes across the turn so a rotated face spans the block again. 1.8
    // checks only for 22.5 degrees: every other angle, 0 included, gets the 45-degree factor.
    let stretch = match (rescale, angle.abs() == 22.5) {
      (false, _) => 1.0,
      (true, true) => 1.0 / sin_cos(Deg(22.5)).1,
      (true, false) => 1.0 / sin_cos(Deg(45.0)).1,
    };

    Self {
      matrix: Matrix3::from(axis_angle(unit, Deg(angle))),
      origin: Vector3::from(rotation.origin),
      scale: Self::stretched(axis, stretch),
    }
  }
}

impl Placement<f64> {
  fn modern(rotation: &ElementRotation) -> Self {
    let origin = Vector3::from(rotation.origin.map(f64::from));

    match rotation.turn {
      Turn::Axis {
        axis,
        angle,
        rescale,
      } => Self {
        matrix: turn(axis, angle),
        origin,
        scale: Self::stretched(
          axis,
          if rescale {
            1.0 / (f64::from(angle) * PI / 180.0).cos()
          } else {
            1.0
          },
        ),
      },
      Turn::Euler([x, y, z]) => Self {
        matrix: turn(Axis::X, x) * turn(Axis::Y, y) * turn(Axis::Z, z),
        origin,
        scale: Vector3::new(1.0, 1.0, 1.0),
      },
    }
  }
}

/// 1.8 places elements in f32. The modern rules work in f64, so faces seen edge-on in the GUI
/// cull the same way every time.
enum BakedRotation {
  Legacy(Placement<f32>),
  Modern(Placement<f64>),
}

impl BakedRotation {
  fn new(rotation: Option<&ElementRotation>, version: Version) -> Self {
    match (version, rotation) {
      (Version::Legacy, None) => Self::Legacy(Placement::identity()),
      (Version::Legacy, Some(rotation)) => Self::Legacy(Placement::legacy(rotation)),
      (Version::Modern, None) => Self::Modern(Placement::identity()),
      (Version::Modern, Some(rotation)) => Self::Modern(Placement::modern(rotation)),
    }
  }

  fn place(&self, point: [f32; 3]) -> [f64; 3] {
    match self {
      Self::Legacy(placement) => placement.apply(Vector3::from(point)).map(f64::from).into(),
      Self::Modern(placement) => placement.apply(Vector3::from(point.map(f64::from))).into(),
    }
  }

  fn turn(&self, normal: [f32; 3]) -> [f64; 3] {
    match self {
      Self::Legacy(placement) => (placement.matrix * Vector3::from(normal))
        .map(f64::from)
        .into(),
      Self::Modern(placement) => (placement.matrix * Vector3::from(normal.map(f64::from))).into(),
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::Transform;

  fn pack(models: &[(&str, &str)]) -> Pack {
    Pack {
      models: models
        .iter()
        .map(|(name, json)| (name.to_string(), json.to_string()))
        .collect(),
      ..Pack::default()
    }
  }

  fn bake_one(element: &str) -> Result<BakedModel, Error> {
    let json =
      format!(r##"{{ "textures": {{ "all": "blocks/test" }}, "elements": [{element}] }}"##);
    bake_model(&pack(&[("block/test", &json)]), "block/test")
  }

  fn rejects(element: &str) -> bool {
    matches!(bake_one(element), Err(Error::InvalidModel { .. }))
  }

  /// Bakes one element and returns its vertices with positions and uvs back in model units.
  fn bake_element(element: &str) -> Vec<Vertex> {
    let model = bake_one(element).unwrap();

    model.submeshes[0]
      .vertices
      .iter()
      .map(|vertex| Vertex {
        position: vertex.position.map(|c| (c + 0.5) * 16.0),
        uv: vertex.uv.map(|c| c * 16.0),
        normal: vertex.normal,
      })
      .collect()
  }

  fn assert_close<const N: usize>(actual: [f32; N], expected: [f32; N]) {
    let close = actual
      .iter()
      .zip(expected)
      .all(|(a, e)| (a - e).abs() < 1e-3);
    assert!(close, "{actual:?} != {expected:?}");
  }

  fn turned_element(axis: &str, angle: f32, rescale: bool) -> String {
    format!(
      r##"{{
        "from": [8, 8, 8], "to": [16, 16, 16],
        "rotation": {{ "origin": [8, 8, 8], "axis": "{axis}", "angle": {angle}, "rescale": {rescale} }},
        "faces": {{ "down": {{ "texture": "#all" }} }}
      }}"##
    )
  }

  /// The last corner of a down face, (16, 8, 16), turned about (8, 8, 8).
  fn turned_corner(axis: &str, angle: f32, rescale: bool) -> Vertex {
    bake_element(&turned_element(axis, angle, rescale))[3]
  }

  #[test]
  fn rotates_elements_about_their_origin() {
    // Worked by hand with cos 22.5 = 0.92388, sin 22.5 = 0.38268 and cos 45 = sin 45 = 0.70711.
    // Rescaling stretches the two turning axes by 1 / cos.
    let cases = [
      ("z", 22.5, false, [15.391, 11.061, 16.0]),
      ("z", 22.5, true, [16.0, 11.314, 16.0]),
      ("y", 45.0, false, [19.314, 8.0, 8.0]),
      ("y", 45.0, true, [24.0, 8.0, 8.0]),
      ("x", -22.5, false, [16.0, 11.061, 15.391]),
      ("x", 45.0, true, [16.0, 0.0, 16.0]),
    ];

    for (axis, angle, rescale, position) in cases {
      assert_close(turned_corner(axis, angle, rescale).position, position);
    }

    // Normals turn with the element and ignore the stretch
    assert_close(turned_corner("z", 22.5, true).normal, [0.383, -0.924, 0.0]);
    assert_close(
      turned_corner("x", -22.5, false).normal,
      [0.0, -0.924, 0.383],
    );

    assert!(rejects(&turned_element("y", 90.0, false)));
  }

  #[test]
  fn turns_and_mirrors_face_uvs() {
    // The south face seen from outside; `rotation` turns the texture clockwise
    let top_left = [0.0, 16.0, 16.0];
    let top_right = [16.0, 16.0, 16.0];
    let bottom_right = [16.0, 0.0, 16.0];
    let bottom_left = [0.0, 0.0, 16.0];

    // uv, rotation, and where texels (2, 4) and (6, 4) land
    let cases = [
      ("[2, 4, 6, 12]", 0, top_left, top_right),
      ("[2, 4, 6, 12]", 90, top_right, bottom_right),
      ("[2, 4, 6, 12]", 180, bottom_right, bottom_left),
      ("[2, 4, 6, 12]", 270, bottom_left, top_left),
      ("[6, 4, 2, 12]", 0, top_right, top_left),
      ("[2, 12, 6, 4]", 0, bottom_left, bottom_right),
    ];

    for (uv, rotation, first, second) in cases {
      let vertices = bake_element(&format!(
        r##"{{
          "from": [0, 0, 0], "to": [16, 16, 16],
          "faces": {{ "south": {{ "uv": {uv}, "rotation": {rotation}, "texture": "#all" }} }}
        }}"##
      ));

      let landing = |texel: [f32; 2]| {
        vertices
          .iter()
          .find(|vertex| vertex.uv == texel)
          .unwrap()
          .position
      };
      assert_eq!(
        (landing([2.0, 4.0]), landing([6.0, 4.0])),
        (first, second),
        "{uv} {rotation}"
      );
    }
  }

  #[test]
  fn derives_default_uvs_from_the_element_bounds() {
    let vertices = bake_element(
      r##"{
        "from": [2, 3, 4], "to": [10, 13, 15],
        "faces": {
          "up": { "texture": "#all" },
          "down": { "texture": "#all" },
          "north": { "texture": "#all" },
          "east": { "texture": "#all" }
        }
      }"##,
    );

    let expected = [
      [2.0, 4.0, 10.0, 15.0],
      [2.0, 4.0, 10.0, 15.0],
      [2.0, 3.0, 10.0, 13.0],
      [4.0, 3.0, 15.0, 13.0],
    ];

    for (face, [u0, v0, u1, v1]) in vertices.chunks(4).zip(expected) {
      assert_close(face[0].uv, [u0, v0]);
      assert_close(face[2].uv, [u1, v1]);
    }
  }

  #[test]
  fn keeps_elements_outside_the_block() {
    let json = r##"{
      "textures": { "all": "blocks/test" },
      "elements": [{
        "from": [-12.16, -3, 20], "to": [32, 2, 31.94],
        "faces": { "up": { "uv": [0, 0, 16, 16], "texture": "#all" } }
      }]
    }"##;

    let model = bake_model(&pack(&[("block/test", json)]), "block/test").unwrap();
    let up = &model.submeshes[0].vertices;

    // Blocks centered on the origin: (-12.16, 2, 20) and (32, 2, 31.94) in model units
    assert_close(up[0].position, [-1.26, -0.375, 0.75]);
    assert_close(up[2].position, [1.5, -0.375, 1.49625]);
    assert_eq!(model.submeshes[0].indices, [0, 1, 2, 0, 2, 3]);

    // 1e100 is past f32's range
    assert!(rejects(
      r##"{ "from": [1e100, 0, 0], "to": [16, 16, 16], "faces": { "up": { "texture": "#all" } } }"##
    ));
  }

  #[test]
  fn resolves_parents_and_texture_variables() {
    let pack = pack(&[
      (
        "block/base",
        r##"{
          "textures": { "particle": "#side", "side": "blocks/base_side", "top": "blocks/base_top" },
          "elements": [{
            "from": [0, 0, 0], "to": [16, 16, 16],
            "faces": {
              "up": { "texture": "#top" },
              "north": { "texture": "#side" },
              "south": { "texture": "#particle" },
              "east": { "texture": "#undefined" }
            }
          }],
          "display": { "head": { "scale": [2, 2, 2] }, "thirdperson": { "rotation": [30, 45, 0] } }
        }"##,
      ),
      (
        "item/child",
        r##"{
          "parent": "minecraft:block/base",
          "textures": { "side": "minecraft:items/child_side" },
          "display": { "head": {}, "thirdperson": { "translation": [0, 1, 0] } }
        }"##,
      ),
      ("item/flat", r#"{ "parent": "builtin/generated" }"#),
      ("block/loop_a", r#"{ "parent": "block/loop_b" }"#),
      ("block/loop_b", r#"{ "parent": "block/loop_a" }"#),
      ("block/array", "[]"),
      ("block/neither", r#"{ "elements": [] }"#),
      (
        "block/both",
        r##"{
          "parent": "block/base",
          "elements": [{ "from": [0, 0, 0], "to": [16, 16, 16], "faces": { "up": { "texture": "#top" } } }]
        }"##,
      ),
      (
        "item/listed_display",
        r#"{ "parent": "block/base", "display": { "head": [] } }"#,
      ),
    ]);

    let model = bake_model(&pack, "item/child").unwrap();

    let faces: Vec<_> = model
      .submeshes
      .iter()
      .map(|submesh| (submesh.texture.as_str(), submesh.vertices.len() / 4))
      .collect();

    // `particle` resolves `#side` from the child, the undefined variable's face is dropped, and the
    // child's identity `head` leaves the parent's in place
    assert_eq!(faces, [("blocks/base_top", 1), ("items/child_side", 2)]);
    assert_eq!(model.display.head.unwrap().scale, [2.0; 3]);

    let thirdperson = Transform {
      translation: [0.0, 1.0, 0.0],
      ..Transform::default()
    };

    assert_eq!(model.display.thirdperson, Some(thirdperson));

    // A parent the pack doesn't supply ends the chain
    assert!(bake_model(&pack, "item/flat").unwrap().submeshes.is_empty());
    assert!(matches!(
      bake_model(&pack, "block/missing"),
      Err(Error::MissingModel(_))
    ));

    for invalid in [
      "block/loop_a",
      "block/array",
      "block/neither",
      "block/both",
      "item/listed_display",
    ] {
      let model = bake_model(&pack, invalid);
      assert!(
        matches!(model, Err(Error::InvalidModel { .. })),
        "{invalid}"
      );
    }
  }

  fn modern(models: &[(&str, &str)], name: &str) -> Result<ModelQuads, Error> {
    bake_quads(&pack(models), name, Version::Modern)
  }

  /// The corners of an element's one face, read with the modern rules.
  fn modern_corners(element: &str) -> [[f32; 3]; 4] {
    let json = format!(r##"{{ "textures": {{ "all": "block/test" }}, "elements": [{element}] }}"##);
    let quads = modern(&[("block/test", &json)], "block/test")
      .unwrap()
      .quads;
    quads[0].corners.map(|corner| corner.map(|c| c as f32))
  }

  #[test]
  fn turns_modern_elements_by_any_angle_or_by_x_y_and_z() {
    let east = |rotation: &str| {
      modern_corners(&format!(
        r##"{{ "from": [8, 0, 0], "to": [8, 16, 16], "rotation": {rotation},
          "faces": {{ "east": {{ "texture": "#all" }} }} }}"##
      ))
    };

    let euler = east(r#"{ "origin": [8, 8, 8], "x": 0, "y": -90, "z": 0 }"#);
    let axis = east(r#"{ "origin": [8, 8, 8], "axis": "y", "angle": -90 }"#);

    for (euler, axis) in euler.into_iter().zip(axis) {
      assert_close(euler, axis);
    }

    // The origin defaults to the block's middle
    let turned = east(r#"{ "y": -90 }"#);
    let expected = [
      [0.0, 16.0, 8.0],
      [0.0, 0.0, 8.0],
      [16.0, 0.0, 8.0],
      [16.0, 16.0, 8.0],
    ];

    for (corner, expected) in turned.into_iter().zip(expected) {
      assert_close(corner, expected);
    }

    // 30 degrees, stretched by 1 / cos 30 = 1.1547 across the turn
    let free = modern_corners(
      r##"{ "from": [8, 8, 8], "to": [16, 16, 16],
        "rotation": { "origin": [8, 8, 8], "axis": "z", "angle": 30, "rescale": true },
        "faces": { "down": { "texture": "#all" } } }"##,
    );

    assert_close(free[3], [16.0, 12.619, 16.0]);
  }

  #[test]
  fn derives_modern_default_uvs() {
    let json = r##"{
      "textures": { "all": "block/test" },
      "elements": [{
        "from": [2, 3, 4], "to": [10, 13, 15],
        "faces": {
          "down": { "texture": "#all" },
          "north": { "texture": "#all" },
          "east": { "texture": "#all" }
        }
      }]
    }"##;

    let quads = modern(&[("block/test", json)], "block/test").unwrap().quads;

    let expected = [
      [2.0, 1.0, 10.0, 12.0],
      [6.0, 3.0, 14.0, 13.0],
      [1.0, 3.0, 12.0, 13.0],
    ];

    for (quad, [u0, v0, u1, v1]) in quads.iter().zip(expected) {
      assert_close(quad.uvs[0].map(|c| (c * 16.0) as f32), [u0, v0]);
      assert_close(quad.uvs[2].map(|c| (c * 16.0) as f32), [u1, v1]);
    }
  }

  #[test]
  fn reads_modern_items_through_their_parents() {
    let models = [
      (
        "item/dyed",
        r##"{
          "parent": "item/base",
          "textures": { "layer1": "#layer0", "layer0": { "sprite": "minecraft:item/leather_boots" } }
        }"##,
      ),
      (
        "item/base",
        r##"{
          "parent": "minecraft:builtin/generated",
          "textures": { "layer0": "item/base", "layer2": "#missing" },
          "display": { "gui": { "scale": [2, 2, 2] } },
          "gui_light": "front"
        }"##,
      ),
      (
        "block/cube",
        r##"{
          "textures": { "all": "block/stone" },
          "elements": [{ "from": [0, 0, 0], "to": [16, 16, 16],
            "faces": { "up": { "texture": "#all", "tintindex": 0 } }, "shade": false }]
        }"##,
      ),
      (
        "block/child",
        r#"{ "parent": "block/cube", "elements": [] }"#,
      ),
      ("block/orphan", r#"{ "parent": "block/missing" }"#),
    ];

    let dyed = modern(&models, "item/dyed").unwrap();

    assert!(dyed.generated);
    assert_eq!(dyed.layers, ["item/leather_boots", "item/leather_boots"]);
    assert_eq!(dyed.gui_light, GuiLight::Front);
    assert_eq!((dyed.chain.len(), dyed.gui_from), (2, Some(1)));
    assert_eq!(dyed.display.gui.unwrap().scale, [2.0; 3]);

    let cube = modern(&models, "block/cube").unwrap();
    assert_eq!(
      (
        cube.quads[0].tint_index,
        cube.quads[0].shade,
        cube.gui_light
      ),
      (Some(0), false, GuiLight::Side)
    );

    // A listed empty array replaces the parent's elements
    assert!(modern(&models, "block/child").unwrap().quads.is_empty());
    assert!(matches!(
      modern(&models, "block/orphan"),
      Err(Error::MissingModel(_))
    ));
  }
}
