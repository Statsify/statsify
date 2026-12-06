//! A small software rasterizer for items, drawn orthographically through their `gui` display
//! with the GUI's lighting.

use cgmath::{
  Deg, ElementWise, Euler, InnerSpace, Matrix3, Quaternion, Rad, SquareMatrix, Vector3,
};
use image::{Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use statsify_minecraft_models::{GuiLight, ALPHA_CUTOFF};

use crate::canvas::channel;

pub(crate) type Vec3 = [f64; 3];

/// A model's display transform: degrees about x, y and z, then translation in model units.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct Transform {
  pub rotation: Vec3,
  pub translation: Vec3,
  pub scale: Vec3,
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

impl From<statsify_minecraft_models::Transform> for Transform {
  fn from(transform: statsify_minecraft_models::Transform) -> Self {
    Self {
      rotation: transform.rotation.map(f64::from),
      translation: transform.translation.map(f64::from),
      scale: transform.scale.map(f64::from),
    }
  }
}

/// A special model's placement: rotations as quaternions around a scale, translation in blocks.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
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

pub(crate) struct Quad {
  /// In model units.
  pub corners: [Vec3; 4],
  pub uvs: [[f64; 2]; 4],
  /// An index into the textures drawn with the quad.
  pub texture: usize,
  pub tint: Option<u32>,
  pub shade: bool,
}

/// Rx · Ry · Rz.
fn euler([x, y, z]: Vec3) -> Matrix3<f64> {
  Matrix3::from(Euler::new(Deg(x), Deg(y), Deg(z)))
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

/// An entity model's box with its texture laid out the usual way: the top and bottom in a row
/// above the four sides.
pub(crate) fn box_quads(
  origin: Vec3,
  size: Vec3,
  [u, v]: [f64; 2],
  texture: (usize, &RgbaImage),
  inflate: f64,
) -> Vec<Quad> {
  let [w, h, d] = size;
  let [x1, y1, z1] = origin.map(|value| value - inflate);
  let [x2, y2, z2] = std::array::from_fn(|i| origin[i] + size[i] + inflate);

  let a = [x1, y1, z1];
  let b = [x2, y1, z1];
  let c = [x2, y2, z1];
  let dd = [x1, y2, z1];
  let e = [x1, y1, z2];
  let f = [x2, y1, z2];
  let g = [x2, y2, z2];
  let hh = [x1, y2, z2];

  let (index, image) = texture;
  let (width, height) = (f64::from(image.width()), f64::from(image.height()));

  let polygon = |corners: [Vec3; 4], u1: f64, v1: f64, u2: f64, v2: f64| Quad {
    corners,
    uvs: [
      [u2 / width, v1 / height],
      [u1 / width, v1 / height],
      [u1 / width, v2 / height],
      [u2 / width, v2 / height],
    ],
    texture: index,
    tint: None,
    shade: true,
  };

  vec![
    polygon([f, b, c, g], u + d + w, v + d, u + d + w + d, v + d + h),
    polygon([a, e, hh, dd], u, v + d, u + d, v + d + h),
    polygon([f, e, a, b], u + d, v, u + d + w, v + d),
    polygon([c, dd, hh, g], u + d + w, v + d, u + d + w + w, v),
    polygon([b, a, dd, c], u + d, v + d, u + d + w, v + d + h),
    polygon(
      [e, f, g, hh],
      u + d + w + d,
      v + d,
      u + d + w + d + w,
      v + d + h,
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
  let outer_matrix = euler(outer.rotation);
  let matrix = outer_matrix * euler(inner.rotation);
  let scale = outer.scale[0];
  let translation =
    Vector3::from(outer.translation) + outer_matrix * (Vector3::from(inner.translation) * scale);

  // Back to x, y and z angles for Rx · Ry · Rz
  let y = matrix.z.x.clamp(-1.0, 1.0).asin();
  let (x, z) = if matrix.z.x.abs() < 0.999_999 {
    (
      (-matrix.z.y).atan2(matrix.z.z),
      (-matrix.y.x).atan2(matrix.x.x),
    )
  } else {
    (matrix.y.z.atan2(matrix.y.y), 0.0)
  };

  Transform {
    rotation: [x, y, z].map(|radians| Deg::from(Rad(radians)).0),
    translation: translation.into(),
    scale: inner.scale.map(|s| s * scale),
  }
}

struct Face<'a> {
  quad: &'a Quad,
  normal: Vector3<f64>,
  screen: [Vec3; 4],
  depth: f64,
}

/// Draws quads into a 16-unit square at `scale` pixels per unit: depth sorted back to front over
/// a z-buffer, back faces culled, texels at or under `ALPHA_CUTOFF` cut and the rest blended.
pub(crate) fn rasterize(
  quads: &[Quad],
  textures: &[RgbaImage],
  display: Option<&Transform>,
  light: GuiLight,
  scale: u32,
) -> RgbaImage {
  let size = 16 * scale;
  let scale = f64::from(scale);
  let mut pixels = RgbaImage::new(size, size);
  let mut depth = vec![f32::NEG_INFINITY; (size * size) as usize];

  let display = display.copied().unwrap_or_default();
  let matrix = euler(display.rotation);
  let center = Vector3::new(8.0, 8.0, 8.0);
  let stretch = Vector3::from(display.scale);
  let translation = Vector3::from(display.translation);

  let mut faces: Vec<Face> = quads
    .iter()
    .map(|quad| {
      let points = quad.corners.map(|corner| {
        matrix * (Vector3::from(corner) - center).mul_element_wise(stretch) + translation
      });

      let normal = (points[1] - points[0]).cross(points[3] - points[0]);

      Face {
        quad,
        normal: normal / normal.magnitude(),
        screen: points.map(|point| [(8.0 + point.x) * scale, (8.0 - point.y) * scale, point.z]),
        depth: points.iter().fold(0.0, |total, point| total + point.z) / 4.0,
      }
    })
    .filter(|face| face.normal.z > 1e-6)
    .collect();

  faces.sort_by(|a, b| a.depth.total_cmp(&b.depth));

  for Face {
    quad,
    normal,
    screen,
    ..
  } in faces
  {
    let Some(texture) = textures.get(quad.texture) else {
      continue;
    };

    let shade = match light {
      GuiLight::Side if quad.shade => brightness(normal),
      _ => 1.0,
    };

    let tint = quad.tint.unwrap_or(0xffffff);
    let [red, green, blue] =
      [16, 8, 0].map(|shift| f64::from(tint >> shift & 0xff) / 255.0 * shade);

    // A pixel's place on the face is p0 + s (p1 - p0) + t (p3 - p0)
    let [p0, p1, _, p3] = screen;
    let (ax, ay) = (p1[0] - p0[0], p1[1] - p0[1]);
    let (bx, by) = (p3[0] - p0[0], p3[1] - p0[1]);
    let determinant = ax * by - ay * bx;

    if determinant.abs() < 1e-9 {
      continue;
    }

    let bound = |axis: usize| {
      let values = screen.map(|point| point[axis]);
      let low = values.into_iter().fold(f64::INFINITY, f64::min);
      let high = values.into_iter().fold(f64::NEG_INFINITY, f64::max);
      let last = f64::from(size - 1);
      (low.floor().max(0.0), high.ceil().min(last))
    };

    let (left, right) = bound(0);
    let (top, bottom) = bound(1);
    let (texture_width, texture_height) = (texture.width(), texture.height());

    for y in top as i64..=bottom as i64 {
      for x in left as i64..=right as i64 {
        let dx = x as f64 + 0.5 - p0[0];
        let dy = y as f64 + 0.5 - p0[1];
        let s = (dx * by - dy * bx) / determinant;
        let t = (ax * dy - ay * dx) / determinant;

        if !(0.0..1.0).contains(&s) || !(0.0..1.0).contains(&t) {
          continue;
        }

        let z = p0[2] + s * (screen[1][2] - p0[2]) + t * (screen[3][2] - p0[2]);
        let index = (y as u32 * size + x as u32) as usize;

        if z < f64::from(depth[index]) {
          continue;
        }

        let uvs = &quad.uvs;
        let u = uvs[0][0] + s * (uvs[1][0] - uvs[0][0]) + t * (uvs[3][0] - uvs[0][0]);
        let v = uvs[0][1] + s * (uvs[1][1] - uvs[0][1]) + t * (uvs[3][1] - uvs[0][1]);
        let texel = |coordinate: f64, size: u32| {
          (coordinate * f64::from(size))
            .floor()
            .clamp(0.0, f64::from(size - 1)) as u32
        };

        let Rgba([r, g, b, alpha]) =
          *texture.get_pixel(texel(u, texture_width), texel(v, texture_height));

        if alpha <= ALPHA_CUTOFF {
          continue;
        }

        let color = [
          f64::from(r) * red,
          f64::from(g) * green,
          f64::from(b) * blue,
        ];
        let out = pixels.get_pixel_mut(x as u32, y as u32);

        if alpha == u8::MAX {
          let [r, g, b] = color.map(channel);
          *out = Rgba([r, g, b, u8::MAX]);
          depth[index] = z as f32;
          continue;
        }

        let a = f64::from(alpha) / 255.0;
        let below = f64::from(out[3]) / 255.0;
        let total = a + below * (1.0 - a);

        for (channel_index, value) in color.into_iter().enumerate() {
          let mixed = (value * a + f64::from(out[channel_index]) * below * (1.0 - a)) / total;
          out[channel_index] = channel(mixed);
        }

        out[3] = channel(total * 255.0);
      }
    }
  }

  pixels
}

#[cfg(test)]
mod tests {
  use super::*;

  fn assert_close(actual: Vec3, expected: Vec3) {
    let close = actual
      .iter()
      .zip(expected)
      .all(|(a, e)| (a - e).abs() < 1e-9);
    assert!(close, "{actual:?} != {expected:?}");
  }

  #[test]
  fn composes_display_transforms() {
    let turn = Transform {
      rotation: [30.0, 225.0, 0.0],
      scale: [0.625; 3],
      ..Transform::default()
    };

    let inner = Transform {
      rotation: [0.0, 0.0, 45.0],
      translation: [1.0, 2.0, 0.0],
      scale: [2.0, 1.0, 1.0],
    };

    let composed = compose(&turn, &inner);
    let point = Vector3::new(3.0, -1.0, 2.0);

    // Turning by the composed angles matches turning by the inner ones and then the outer ones
    assert_close(
      (euler(composed.rotation) * point).into(),
      (euler(turn.rotation) * (euler(inner.rotation) * point)).into(),
    );

    assert_close(composed.scale, [1.25, 0.625, 0.625]);
    assert_close(
      composed.translation,
      (euler(turn.rotation) * Vector3::new(0.625, 1.25, 0.0)).into(),
    );
    assert_eq!(compose(&turn, &Transform::default()).scale, turn.scale);
  }
}
