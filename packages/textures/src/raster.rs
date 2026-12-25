use std::ops::RangeInclusive;

use cgmath::{Deg, ElementWise, Euler, InnerSpace, Matrix3, Quaternion, SquareMatrix, Vector3};
use image::{Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use statsify_minecraft_models::{GuiLight, ALPHA_CUTOFF};

use crate::canvas::channel;

pub(crate) type Vec3 = [f64; 3];

/// A model's gui display transform: scale, then rotation, then translation in model units.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct Transform {
  pub rotation: [Vec3; 3],
  pub translation: Vec3,
  pub scale: Vec3,
}

impl Default for Transform {
  fn default() -> Self {
    Self {
      rotation: Matrix3::identity().into(),
      translation: [0.0; 3],
      scale: [1.0; 3],
    }
  }
}

impl From<statsify_minecraft_models::Transform> for Transform {
  fn from(transform: statsify_minecraft_models::Transform) -> Self {
    let [x, y, z] = transform.rotation.map(f64::from);

    Self {
      rotation: Matrix3::from(Euler::new(Deg(x), Deg(y), Deg(z))).into(),
      translation: transform.translation.map(f64::from),
      scale: transform.scale.map(f64::from),
    }
  }
}

/// A special model's placement: rotations as quaternions around a scale, translation in blocks.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub(crate) struct Transformation {
  pub left_rotation: [f64; 4],
  pub right_rotation: [f64; 4],
  pub scale: Vec3,
  pub translation: Vec3,
}

impl Default for Transformation {
  fn default() -> Self {
    Self {
      left_rotation: [0.0, 0.0, 0.0, 1.0],
      right_rotation: [0.0, 0.0, 0.0, 1.0],
      scale: [1.0; 3],
      translation: [0.0; 3],
    }
  }
}

/// A face in model units, with indices into the textures and tints drawn with it.
#[derive(Serialize, Deserialize)]
pub(crate) struct Quad {
  pub corners: [Vec3; 4],
  pub uvs: [[f64; 2]; 4],
  pub texture: usize,
  pub tint: Option<usize>,
  pub shade: bool,
}

impl From<statsify_minecraft_models::Quad> for Quad {
  fn from(quad: statsify_minecraft_models::Quad) -> Self {
    Self {
      corners: quad.corners,
      uvs: quad.uvs,
      texture: quad.texture,
      tint: quad
        .tint_index
        .and_then(|index| usize::try_from(index).ok()),
      shade: quad.shade,
    }
  }
}

fn quaternion([x, y, z, w]: [f64; 4]) -> Matrix3<f64> {
  Matrix3::from(Quaternion::new(w, x, y, z))
}

pub(crate) fn transform_quads(quads: &mut [Quad], transformation: &Transformation) {
  let matrix = quaternion(transformation.left_rotation)
    * Matrix3::from_diagonal(Vector3::from(transformation.scale))
    * quaternion(transformation.right_rotation);
  let translation = Vector3::from(transformation.translation) * 16.0;

  for quad in quads {
    for corner in &mut quad.corners {
      *corner = (matrix * Vector3::from(*corner) + translation).into();
    }
  }
}

const SHEET_WIDTH: f64 = 64.0;

/// An entity model's box, its texture laid out as the game's: top and bottom above the sides.
pub(crate) fn box_quads(
  origin: Vec3,
  size: Vec3,
  [u, v]: [f64; 2],
  texture: &RgbaImage,
  inflate: f64,
) -> Vec<Quad> {
  let [width, height, depth] = size;
  let [x1, y1, z1] = origin.map(|value| value - inflate);
  let [x2, y2, z2] = std::array::from_fn(|i| origin[i] + size[i] + inflate);

  // Every entity model lays its boxes out on a sheet 64 texels wide, which a pack may draw larger
  let sheet_height = f64::from(texture.height()) * SHEET_WIDTH / f64::from(texture.width());

  let face = |corners: [Vec3; 4], [left, top]: [f64; 2], [right, bottom]: [f64; 2]| {
    let [left, right] = [left, right].map(|u| u / SHEET_WIDTH);
    let [top, bottom] = [top, bottom].map(|v| v / sheet_height);

    Quad {
      corners,
      uvs: [[right, top], [left, top], [left, bottom], [right, bottom]],
      texture: 0,
      tint: None,
      shade: true,
    }
  };

  // Where each side starts across the sheet, and where the row of sides starts and ends
  let west = u;
  let north = west + depth;
  let east = north + width;
  let south = east + depth;
  let end = south + width;
  let sides = v + depth;
  let bottom = sides + height;

  vec![
    face(
      [[x2, y1, z2], [x2, y1, z1], [x2, y2, z1], [x2, y2, z2]],
      [east, sides],
      [south, bottom],
    ),
    face(
      [[x1, y1, z1], [x1, y1, z2], [x1, y2, z2], [x1, y2, z1]],
      [west, sides],
      [north, bottom],
    ),
    face(
      [[x2, y1, z2], [x1, y1, z2], [x1, y1, z1], [x2, y1, z1]],
      [north, v],
      [east, sides],
    ),
    face(
      [[x2, y2, z1], [x1, y2, z1], [x1, y2, z2], [x2, y2, z2]],
      [east, sides],
      [east + width, v],
    ),
    face(
      [[x2, y1, z1], [x1, y1, z1], [x1, y2, z1], [x2, y2, z1]],
      [north, sides],
      [east, bottom],
    ),
    face(
      [[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]],
      [south, sides],
      [end, bottom],
    ),
  ]
}

// The game's two GUI item lights, moved into model space after the y flip
const LIGHTS: [Vector3<f64>; 2] = [
  Vector3::new(-0.9334, 0.2627, -0.2443),
  Vector3::new(-0.1036, 0.9766, 0.1884),
];

fn brightness(normal: Vector3<f64>) -> f64 {
  let [first, second] = LIGHTS.map(|light| normal.dot(light).max(0.0));
  (0.4 + 0.6 * (first + second)).min(1.0)
}

/// One display transform applied inside another. The outer one's scale must be uniform.
pub(crate) fn compose(outer: &Transform, inner: &Transform) -> Transform {
  let rotation = Matrix3::from(outer.rotation);
  let scale = outer.scale[0];
  let translation =
    Vector3::from(outer.translation) + rotation * (Vector3::from(inner.translation) * scale);

  Transform {
    rotation: (rotation * Matrix3::from(inner.rotation)).into(),
    translation: translation.into(),
    scale: inner.scale.map(|s| s * scale),
  }
}

/// A quad placed on the icon, its corners in pixels and their depth in model units.
struct Face<'a> {
  quad: &'a Quad,
  normal: Vector3<f64>,
  screen: [Vec3; 4],
  depth: f64,
}

impl<'a> Face<'a> {
  fn new(quad: &'a Quad, display: &Transform, scale: f64) -> Self {
    let rotation = Matrix3::from(display.rotation);
    let center = Vector3::new(8.0, 8.0, 8.0);
    let stretch = Vector3::from(display.scale);
    let translation = Vector3::from(display.translation);

    let points = quad.corners.map(|corner| {
      rotation * (Vector3::from(corner) - center).mul_element_wise(stretch) + translation
    });

    let normal = (points[1] - points[0]).cross(points[3] - points[0]);

    Self {
      quad,
      normal: normal / normal.magnitude(),
      screen: points.map(|point| [(8.0 + point.x) * scale, (8.0 - point.y) * scale, point.z]),
      depth: points.iter().fold(0.0, |total, point| total + point.z) / 4.0,
    }
  }

  /// The pixels its corners span along an axis, within the icon.
  fn span(&self, axis: usize, size: u32) -> RangeInclusive<i64> {
    let values = self.screen.map(|point| point[axis]);
    let low = values.into_iter().fold(f64::INFINITY, f64::min);
    let high = values.into_iter().fold(f64::NEG_INFINITY, f64::max);

    low.floor().max(0.0) as i64..=high.ceil().min(f64::from(size - 1)) as i64
  }

  /// How far a pixel is from the first corner to the second and to the fourth, if it's on the face.
  fn place(&self, x: i64, y: i64) -> Option<[f64; 2]> {
    let [first, second, _, fourth] = self.screen;
    let (ax, ay) = (second[0] - first[0], second[1] - first[1]);
    let (bx, by) = (fourth[0] - first[0], fourth[1] - first[1]);
    let determinant = ax * by - ay * bx;

    let dx = x as f64 + 0.5 - first[0];
    let dy = y as f64 + 0.5 - first[1];
    let place = [
      (dx * by - dy * bx) / determinant,
      (ax * dy - ay * dx) / determinant,
    ];

    let is_edge_on = determinant.abs() < 1e-9;
    let is_inside = place.iter().all(|value| (0.0..1.0).contains(value));

    (is_inside && !is_edge_on).then_some(place)
  }

  /// How much of each color channel its light and tint keep.
  fn color(&self, light: GuiLight, tints: &[u32]) -> [f64; 3] {
    let shade = match light {
      GuiLight::Side if self.quad.shade => brightness(self.normal),
      _ => 1.0,
    };

    let tint = self.quad.tint.and_then(|index| tints.get(index));
    let tint = tint.copied().unwrap_or(0xffffff);

    [16, 8, 0].map(|shift| f64::from(tint >> shift & 0xff) / 255.0 * shade)
  }
}

/// The value at a place on a face, from the values at its corners.
fn interpolate([first, second, _, fourth]: [f64; 4], [s, t]: [f64; 2]) -> f64 {
  first + s * (second - first) + t * (fourth - first)
}

/// The texture's pixel at a place from 0 to 1 across and down it.
fn sample(texture: &RgbaImage, [u, v]: [f64; 2]) -> Rgba<u8> {
  let texel = |place: f64, size: u32| {
    let texel = (place * f64::from(size)).floor();
    texel.clamp(0.0, f64::from(size - 1)) as u32
  };

  *texture.get_pixel(texel(u, texture.width()), texel(v, texture.height()))
}

fn blend(pixel: &mut Rgba<u8>, color: [f64; 3], alpha: u8) {
  if alpha == u8::MAX {
    let [red, green, blue] = color.map(channel);
    *pixel = Rgba([red, green, blue, alpha]);
    return;
  }

  let above = f64::from(alpha) / 255.0;
  let below = f64::from(pixel[3]) / 255.0;
  let total = above + below * (1.0 - above);

  for (channel_index, value) in color.into_iter().enumerate() {
    let under = f64::from(pixel[channel_index]) * below * (1.0 - above);
    pixel[channel_index] = channel((value * above + under) / total);
  }

  pixel[3] = channel(total * 255.0);
}

pub(crate) fn rasterize(
  quads: &[Quad],
  textures: &[RgbaImage],
  tints: &[u32],
  display: Option<&Transform>,
  light: GuiLight,
  scale: u32,
) -> RgbaImage {
  let size = 16 * scale;
  let mut pixels = RgbaImage::new(size, size);
  let mut depth = vec![f64::NEG_INFINITY; (size * size) as usize];

  let display = display.copied().unwrap_or_default();
  let mut faces: Vec<_> = quads
    .iter()
    .map(|quad| Face::new(quad, &display, f64::from(scale)))
    .filter(|face| face.normal.z > 1e-6)
    .collect();

  faces.sort_by(|a, b| a.depth.total_cmp(&b.depth));

  for face in faces {
    let texture = &textures[face.quad.texture];
    let [red, green, blue] = face.color(light, tints);

    for y in face.span(1, size) {
      for x in face.span(0, size) {
        let Some(place) = face.place(x, y) else {
          continue;
        };

        let z = interpolate(face.screen.map(|corner| corner[2]), place);
        let index = (y as u32 * size + x as u32) as usize;

        if z < depth[index] {
          continue;
        }

        let uv = [0, 1].map(|axis| interpolate(face.quad.uvs.map(|uv| uv[axis]), place));
        let Rgba([r, g, b, alpha]) = sample(texture, uv);

        if alpha <= ALPHA_CUTOFF {
          continue;
        }

        let color = [
          f64::from(r) * red,
          f64::from(g) * green,
          f64::from(b) * blue,
        ];

        let pixel = pixels.get_pixel_mut(x as u32, y as u32);
        blend(pixel, color, alpha);

        // A see-through pixel leaves what's behind it to draw
        if alpha == u8::MAX {
          depth[index] = z;
        }
      }
    }
  }

  pixels
}
