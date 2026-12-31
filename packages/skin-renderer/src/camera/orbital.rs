use cgmath::{perspective, Angle, Deg, EuclideanSpace, InnerSpace, Matrix4, Point3, Vector3};

use super::CameraBehavior;
use crate::geometry::coordinate::Coordinate;

const TWO_PI: f32 = std::f32::consts::PI * 2.0;
const FIT_MARGIN: f32 = 4.0;
const FIT_ROUNDS: usize = 3;

#[derive(Debug)]
pub struct OrbitalCamera {
  target: Point3<f32>,

  width: f32,
  height: f32,

  // spherical coordinates
  radius: f32,
  // Horizontal angle
  theta: f32,
  // Vertical angle
  phi: f32,

  // How far you can zoom in and out
  min_radius: f32,
  max_radius: f32,

  // How far you can orbit horizontally
  // If set, the interval [ min, max ] must be a sub-interval of [ - 2 PI, 2 PI ], with ( max - min
  // < 2 PI )
  min_polar_angle: f32,
  max_polar_angle: f32,

  // How far you can orbit verticaly, upper and lower limits.
  // Range is 0 to Math.PI radians.
  min_azimuth_angle: f32,
  max_azimuth_angle: f32,

  fovy: f32,
  znear: f32,
  zfar: f32,

  sensitivity: f32,
  zoom_sensitivity: f32,
}

impl OrbitalCamera {
  pub fn new(target: Point3<f32>, width: f32, height: f32) -> Self {
    Self {
      target,

      width,
      height,

      min_radius: 50.0,
      max_radius: 100.0,

      radius: 50.0,
      theta: -0.3,
      phi: 1.383,

      min_polar_angle: f32::NEG_INFINITY,
      max_polar_angle: f32::INFINITY,

      min_azimuth_angle: f32::EPSILON,
      max_azimuth_angle: std::f32::consts::PI - f32::EPSILON,

      fovy: 40.0,
      znear: 0.1,
      zfar: 1000.0,

      sensitivity: 1.0,
      zoom_sensitivity: 0.1,
    }
  }

  pub fn with_theta(mut self, theta: f32) -> Self {
    self.update_theta(theta);
    self
  }

  pub fn fitted(mut self, points: &[Vector3<f32>]) -> Self {
    let back = (self.eye() - self.target).normalize();
    let right = Vector3::unit_y().cross(back).normalize();
    let up = back.cross(right);

    let half_fov_tan = Deg(self.fovy / 2.0).tan();
    let half_height = half_fov_tan * (1.0 - 2.0 * FIT_MARGIN / self.height);
    let half_width =
      half_fov_tan * self.width / self.height * (1.0 - 2.0 * FIT_MARGIN / self.width);

    self.radius = self.min_radius;

    for _ in 0..FIT_ROUNDS {
      let target = self.target.to_vec();

      for axis in [right, up] {
        let mut low = f32::MAX;
        let mut high = f32::MIN;

        for point in points {
          let point = point - target;
          let offset = point.dot(axis) / (self.radius - point.dot(back));

          low = low.min(offset);
          high = high.max(offset);
        }

        self.target += axis * self.radius * (low + high) / 2.0;
      }

      let centered_target = self.target.to_vec();

      self.radius = self.min_radius;

      for point in points {
        let point = point - centered_target;
        let across = point.dot(right).abs() / half_width;
        let upward = point.dot(up).abs() / half_height;

        self.radius = self.radius.max(point.dot(back) + across.max(upward));
      }
    }

    self
  }

  fn update_radius(&mut self, radius: f32) {
    self.radius = radius.clamp(self.min_radius, self.max_radius);
  }

  fn update_theta(&mut self, theta: f32) {
    self.theta = theta.clamp(self.min_polar_angle, self.max_polar_angle);
  }

  fn update_phi(&mut self, phi: f32) {
    self.phi = phi.clamp(self.min_azimuth_angle, self.max_azimuth_angle);
  }
}

impl CameraBehavior for OrbitalCamera {
  fn eye(&self) -> Point3<f32> {
    let x = self.radius * self.phi.sin() * self.theta.sin();
    let y = self.radius * self.phi.cos();
    let z = self.radius * self.phi.sin() * self.theta.cos();

    self.target + Vector3::new(x, y, z)
  }

  fn view_projection_matrix(&self) -> Matrix4<f32> {
    let eye = self.eye();
    let view = Matrix4::look_at_rh(eye, self.target, Vector3::unit_y());

    let proj = perspective(
      Deg(self.fovy),
      self.width / self.height,
      self.znear,
      self.zfar,
    );

    proj * view
  }

  fn process_mouse_movement(&mut self, delta: Coordinate<f64>) {
    let (dx, dy) = (delta.0 as f32, delta.1 as f32);

    let dtheta = TWO_PI * dx * self.sensitivity / self.height;
    let dphi = TWO_PI * dy * self.sensitivity / self.height;

    self.update_theta(self.theta - dtheta);
    self.update_phi(self.phi - dphi);
  }

  fn process_mouse_scroll(&mut self, delta: f32) {
    self.update_radius(self.radius - (delta * self.zoom_sensitivity));
  }
}

#[cfg(test)]
mod tests {
  use cgmath::Vector4;

  use super::*;

  const WIDTH: f32 = 300.0;
  const HEIGHT: f32 = 200.0;

  fn points() -> Vec<Vector3<f32>> {
    [
      [70.0, -12.0, 25.0],
      [40.0, 3.0, 20.0],
      [28.0, -30.0, 41.0],
      [44.0, -10.0, 9.0],
    ]
    .into_iter()
    .map(Vector3::from)
    .collect()
  }

  // Pixels from the points to the left, right, bottom and top edges of the frame
  fn gaps(camera: &OrbitalCamera) -> [f32; 4] {
    let view_projection = camera.view_projection_matrix();

    points().iter().fold([f32::MAX; 4], |gaps, point| {
      let clip = view_projection * Vector4::new(point.x, point.y, point.z, 1.0);
      let (x, y) = (clip.x / clip.w, clip.y / clip.w);
      let edges = [x + 1.0, 1.0 - x, y + 1.0, 1.0 - y];
      let sizes = [WIDTH, WIDTH, HEIGHT, HEIGHT];
      std::array::from_fn(|side| gaps[side].min(edges[side] * sizes[side] / 2.0))
    })
  }

  fn camera() -> OrbitalCamera {
    OrbitalCamera::new(Point3::new(40.0, -12.0, 25.0), WIDTH, HEIGHT).with_theta(0.7)
  }

  #[test]
  fn fits_points_inside_the_margin() {
    let mut camera = camera();
    camera.min_radius = 0.0;

    let camera = camera.fitted(&points());
    let nearest = gaps(&camera).into_iter().fold(f32::MAX, f32::min);
    assert!((nearest - 4.0).abs() < 0.01, "{nearest}");
  }
}
