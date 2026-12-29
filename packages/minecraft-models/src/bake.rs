use cgmath::{Deg, ElementWise, Matrix3, SquareMatrix, Vector3, Zero};

use serde::{Deserialize, Serialize};

use crate::model::{Axis, Direction, Element, ElementRotation, GuiLight, Model, Transform, Turn};
use crate::{Error, ModelSource};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Quad {
  pub texture: usize,
  /// Corners in model units, 0 to 16 across the block, turned with their element.
  pub corners: [[f64; 3]; 4],
  pub uvs: [[f64; 2]; 4],
  pub tint: Option<usize>,
  pub shade: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelQuads {
  pub quads: Vec<Quad>,
  pub generated: bool,
  pub textures: Vec<String>,
  pub gui: Option<Transform>,
  pub gui_light: GuiLight,
}

const W: usize = 0;
const E: usize = 1;
const D: usize = 0;
const U: usize = 1;
const N: usize = 0;
const S: usize = 1;

// The game's corner order for each face, in `Direction` order
const CORNERS: [[[usize; 3]; 4]; 6] = [
  [[W, D, S], [W, D, N], [E, D, N], [E, D, S]],
  [[W, U, N], [W, U, S], [E, U, S], [E, U, N]],
  [[E, U, N], [E, D, N], [W, D, N], [W, U, N]],
  [[W, U, S], [W, D, S], [E, D, S], [E, U, S]],
  [[W, U, N], [W, D, N], [W, D, S], [W, U, S]],
  [[E, U, S], [E, D, S], [E, D, N], [E, U, N]],
];

pub fn bake_quads(models: &impl ModelSource, name: &str) -> Result<ModelQuads, Error> {
  let model = Model::load(models, name)?;
  let gui = model.displays().find_map(|display| display.gui);

  let (quads, textures) = if model.generated {
    (Vec::new(), model.layers())
  } else {
    bake_elements(&model, default_uv)
  };

  Ok(ModelQuads {
    quads,
    generated: model.generated,
    textures,
    gui,
    gui_light: model.gui_light(),
  })
}

pub(crate) fn bake_elements(
  model: &Model,
  default_uv: fn(Direction, &Element) -> [f64; 4],
) -> (Vec<Quad>, Vec<String>) {
  let mut quads = Vec::new();
  let mut textures = Vec::new();

  for element in model.elements() {
    let placement = Placement::new(element.rotation.as_ref());
    let bounds = [element.from, element.to].map(|corner| corner.map(f64::from));

    for (&direction, face) in &element.faces {
      let Some(texture) = model.resolve_texture(&face.texture) else {
        continue;
      };

      let known = textures.iter().position(|name| *name == texture);
      let texture = known.unwrap_or_else(|| {
        textures.push(texture);
        textures.len() - 1
      });

      let uv = match face.uv {
        Some(uv) => uv.map(f64::from),
        None => default_uv(direction, element),
      };

      quads.push(Quad {
        texture,
        corners: CORNERS[direction as usize]
          .map(|sides| placement.apply(std::array::from_fn(|axis| bounds[sides[axis]][axis]))),
        uvs: turned_uvs(uv, face.rotation),
        tint: face.tint,
        shade: element.shade.unwrap_or(true),
      });
    }
  }

  (quads, textures)
}

fn turned_uvs(uv: [f64; 4], degrees: usize) -> [[f64; 2]; 4] {
  let [u0, v0, u1, v1] = uv.map(|c| c / 16.0);
  let mut uvs = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];

  uvs.rotate_left(degrees / 90 % 4);
  uvs
}

fn default_uv(direction: Direction, element: &Element) -> [f64; 4] {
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

struct Placement {
  matrix: Matrix3<f64>,
  origin: Vector3<f64>,
  scale: Vector3<f64>,
}

impl Placement {
  fn new(rotation: Option<&ElementRotation>) -> Self {
    let mut placement = Self {
      matrix: Matrix3::identity(),
      origin: Vector3::zero(),
      scale: Vector3::new(1.0, 1.0, 1.0),
    };

    let Some(rotation) = rotation else {
      return placement;
    };

    placement.origin = Vector3::from(rotation.origin.map(f64::from));

    match rotation.turn {
      Turn::Axis {
        axis,
        angle,
        rescale,
      } => {
        placement.matrix = turn(axis, angle);

        if rescale {
          placement.scale = stretch(axis, angle);
        }
      }
      Turn::Euler { x, y, z } => {
        placement.matrix = turn(Axis::X, x) * turn(Axis::Y, y) * turn(Axis::Z, z);
      }
    }

    placement
  }

  fn apply(&self, point: [f64; 3]) -> [f64; 3] {
    let turned = self.matrix * (Vector3::from(point) - self.origin);
    (turned.mul_element_wise(self.scale) + self.origin).into()
  }
}

fn turn(axis: Axis, degrees: f32) -> Matrix3<f64> {
  let angle = Deg(f64::from(degrees));

  match axis {
    Axis::X => Matrix3::from_angle_x(angle),
    Axis::Y => Matrix3::from_angle_y(angle),
    Axis::Z => Matrix3::from_angle_z(angle),
  }
}

fn stretch(axis: Axis, degrees: f32) -> Vector3<f64> {
  let stretch = 1.0 / f64::from(degrees).to_radians().cos();

  match axis {
    Axis::X => Vector3::new(1.0, stretch, stretch),
    Axis::Y => Vector3::new(stretch, 1.0, stretch),
    Axis::Z => Vector3::new(stretch, stretch, 1.0),
  }
}

#[cfg(test)]
mod tests {
  use std::collections::HashMap;

  use super::*;

  struct Models(HashMap<&'static str, String>);

  impl ModelSource for Models {
    fn model(&self, name: &str) -> Option<&[u8]> {
      self.0.get(name).map(String::as_bytes)
    }
  }

  fn bake_face(element: &str) -> Quad {
    let json = format!(r##"{{ "textures": {{ "all": "block/test" }}, "elements": [{element}] }}"##);
    let models = Models(HashMap::from([("block/test", json)]));

    bake_quads(&models, "block/test").unwrap().quads.remove(0)
  }

  fn assert_close<const N: usize>(actual: [f64; N], expected: [f64; N]) {
    let close = actual
      .iter()
      .zip(expected)
      .all(|(a, e)| (a - e).abs() < 1e-3);
    assert!(close, "{actual:?} != {expected:?}");
  }

  /// The last corner of a down face, (16, 8, 16), turned about (8, 8, 8).
  fn turned_corner(rotation: &str) -> [f64; 3] {
    let element = format!(
      r##"{{ "from": [8, 8, 8], "to": [16, 16, 16], "faces": {{ "down": {{ "texture": "#all" }} }},
        "rotation": {{ "origin": [8, 8, 8], {rotation} }} }}"##
    );

    bake_face(&element).corners[3]
  }

  #[test]
  fn turns_elements_about_their_origin() {
    let cases = [
      (r#""axis": "z", "angle": 22.5"#, [15.391, 11.061, 16.0]),
      (r#""axis": "y", "angle": 45"#, [19.314, 8.0, 8.0]),
      (
        r#""axis": "y", "angle": 45, "rescale": true"#,
        [24.0, 8.0, 8.0],
      ),
      (
        r#""axis": "z", "angle": 30, "rescale": true"#,
        [16.0, 12.619, 16.0],
      ),
      (r#""axis": "y", "angle": -90"#, [0.0, 8.0, 16.0]),
      (r#""x": 0, "y": -90, "z": 0"#, [0.0, 8.0, 16.0]),
      (r#""x": -90, "y": -90, "z": 0"#, [0.0, 16.0, 8.0]),
    ];

    for (rotation, corner) in cases {
      assert_close(turned_corner(rotation), corner);
    }
  }

  #[test]
  fn turns_and_mirrors_face_uvs() {
    // `rotation` turns the texture clockwise on the south face as seen from outside
    let top_left = [0.0, 16.0, 16.0];
    let top_right = [16.0, 16.0, 16.0];
    let bottom_right = [16.0, 0.0, 16.0];
    let bottom_left = [0.0, 0.0, 16.0];

    let cases = [
      ("[2, 4, 6, 12]", 0, top_left, top_right),
      ("[2, 4, 6, 12]", 90, top_right, bottom_right),
      ("[2, 4, 6, 12]", 180, bottom_right, bottom_left),
      ("[2, 4, 6, 12]", 270, bottom_left, top_left),
      ("[6, 4, 2, 12]", 0, top_right, top_left),
      ("[2, 12, 6, 4]", 0, bottom_left, bottom_right),
    ];

    for (uv, rotation, texel_2_4, texel_6_4) in cases {
      let quad = bake_face(&format!(
        r##"{{ "from": [0, 0, 0], "to": [16, 16, 16], "faces": {{
          "south": {{ "uv": {uv}, "rotation": {rotation}, "texture": "#all" }}
        }} }}"##
      ));

      let landing = |texel: [f64; 2]| {
        let corner = quad.uvs.iter().position(|uv| uv.map(|c| c * 16.0) == texel);
        quad.corners[corner.unwrap()]
      };

      assert_eq!(
        (landing([2.0, 4.0]), landing([6.0, 4.0])),
        (texel_2_4, texel_6_4),
        "{uv} {rotation}"
      );
    }
  }

  #[test]
  fn derives_default_uvs_from_the_element_bounds() {
    let element: Element =
      serde_json::from_str(r#"{ "from": [2, 3, 4], "to": [10, 13, 15], "faces": {} }"#).unwrap();

    for (direction, uv) in [
      (Direction::Down, [2.0, 1.0, 10.0, 12.0]),
      (Direction::Up, [2.0, 4.0, 10.0, 15.0]),
      (Direction::North, [6.0, 3.0, 14.0, 13.0]),
      (Direction::East, [1.0, 3.0, 12.0, 13.0]),
    ] {
      assert_eq!(default_uv(direction, &element), uv);
    }
  }

  #[test]
  fn reads_models_through_their_parents() {
    let models = Models(HashMap::from([
      (
        "item/dyed",
        r##"{ "parent": "item/base", "textures": {
          "layer1": "#layer0", "layer0": { "sprite": "minecraft:item/leather_boots" }
        } }"##
          .to_string(),
      ),
      (
        "item/base",
        r##"{ "parent": "minecraft:builtin/generated", "gui_light": "front",
          "textures": { "layer0": "item/base", "layer2": "#missing" },
          "display": { "gui": { "scale": [2, 2, 2] } } }"##
          .to_string(),
      ),
      (
        "block/cube",
        r##"{ "textures": { "all": "block/stone" }, "elements": [{ "from": [0, 0, 0],
          "to": [16, 16, 16], "shade": false, "faces": {
            "up": { "texture": "#all", "tintindex": 0 }, "east": { "texture": "#undefined" }
          } }] }"##
          .to_string(),
      ),
      (
        "block/child",
        r#"{ "parent": "minecraft:block/cube", "textures": { "all": "block/dirt" } }"#.to_string(),
      ),
      (
        "block/orphan",
        r#"{ "parent": "block/missing" }"#.to_string(),
      ),
      ("block/loop", r#"{ "parent": "block/loop" }"#.to_string()),
      ("block/array", "[]".to_string()),
    ]));

    let dyed = bake_quads(&models, "item/dyed").unwrap();

    assert!(dyed.generated && dyed.quads.is_empty());
    assert_eq!(dyed.textures, ["item/leather_boots", "item/leather_boots"]);
    assert_eq!(dyed.gui_light, GuiLight::Front);
    assert_eq!(dyed.gui.unwrap().scale, [2.0; 3]);

    let child = bake_quads(&models, "block/child").unwrap();

    assert_eq!(child.quads.len(), 1);
    assert_eq!(
      (child.quads[0].tint, child.quads[0].shade),
      (Some(0), false)
    );
    assert_eq!(child.textures, ["block/dirt"]);
    assert_eq!(child.gui_light, GuiLight::Side);

    assert!(matches!(
      bake_quads(&models, "block/orphan"),
      Err(Error::MissingModel(_))
    ));

    for invalid in ["block/loop", "block/array"] {
      let error = bake_quads(&models, invalid).unwrap_err();
      assert!(matches!(error, Error::InvalidModel { .. }), "{invalid}");
    }
  }
}
