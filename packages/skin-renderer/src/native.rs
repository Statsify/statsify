use cgmath::{EuclideanSpace, Point3};
use napi::bindgen_prelude::*;
use napi_derive::napi;
use statsify_render_core::camera::{Camera, OrbitalCamera};
use statsify_render_core::renderer::native::NativeBackend;
use statsify_render_core::renderer::Renderer;
use tokio::sync::OnceCell;

use crate::armor::Armor;
use crate::error::Error;
use crate::model::{Model, ModelKind, ModelOptions, ModelOuterLayer};
use crate::pose::Pose;

const MIN_CAMERA_RADIUS: f32 = 50.0;
const SKIN_WIDTH: u32 = 460;
const SKIN_HEIGHT: u32 = 800;

static SKIN_RENDERER: OnceCell<Renderer<NativeBackend>> = OnceCell::const_new();

pub(crate) async fn draw_blocking(
  draw: impl FnOnce(&Renderer<NativeBackend>) -> crate::error::Result<Vec<u8>> + Send + 'static,
) -> Result<Buffer> {
  let renderer = SKIN_RENDERER
    .get_or_try_init(Renderer::new)
    .await
    .map_err(Error::from)?;

  let png = spawn_blocking(move || draw(renderer))
    .await
    .map_err(|error| Error::RenderPanicked(error.to_string()))??;

  Ok(png.into())
}

#[napi(object)]
#[derive(Default)]
pub struct RenderOptions {
  pub armor: Option<Armor>,
  /// Enchantment glint texture (PNG), needed when an armor piece is enchanted.
  pub glint: Option<Uint8Array>,
  /// Cape texture (PNG).
  pub cape: Option<Uint8Array>,
  /// Camera angle around the player in radians: 0 faces the front, π the back.
  /// Defaults to -0.3.
  pub yaw: Option<f64>,
  pub pose: Option<Pose>,
}

#[napi]
pub async fn render_skin(
  skin: Uint8Array,
  slim: bool,
  extruded: bool,
  options: Option<RenderOptions>,
) -> Result<Buffer> {
  let options = options.unwrap_or_default();
  draw_blocking(move |renderer| draw_skin(renderer, &skin, slim, extruded, options)).await
}

fn draw_skin(
  renderer: &Renderer<NativeBackend>,
  skin: &[u8],
  slim: bool,
  extruded: bool,
  options: RenderOptions,
) -> crate::error::Result<Vec<u8>> {
  let model = Model::load(
    renderer,
    skin,
    ModelKind::new(slim),
    ModelOuterLayer::new(extruded),
    &ModelOptions {
      armor: options.armor.unwrap_or_default(),
      glint: options.glint.as_deref(),
      cape: options.cape.as_deref(),
      pose: options.pose.unwrap_or_default(),
      ..ModelOptions::default()
    },
  )?;

  let mut camera = OrbitalCamera::new(Point3::origin(), SKIN_WIDTH as f32, SKIN_HEIGHT as f32);

  if let Some(yaw) = options.yaw {
    camera = camera.with_theta(yaw as f32);
  }

  let camera = Camera::Orbital(camera.fitted(model.points(), MIN_CAMERA_RADIUS));

  Ok(renderer.render(&model.draw_items(), &camera, SKIN_WIDTH, SKIN_HEIGHT)?)
}
