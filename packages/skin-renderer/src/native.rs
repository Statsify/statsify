use napi::bindgen_prelude::*;
use napi_derive::napi;
use tokio::sync::OnceCell;

use crate::armor::Armor;
use crate::model::{Model, ModelKind, ModelOptions, ModelOuterLayer};
use crate::pose::Pose;
use crate::renderer::native::NativeBackend;
use crate::renderer::{SkinRender, SkinRenderer};

static SKIN_RENDERER: OnceCell<SkinRenderer<NativeBackend>> = OnceCell::const_new();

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
  let renderer = SKIN_RENDERER
    .get_or_try_init(|| SkinRenderer::new(460, 800))
    .await?;
  let options = options.unwrap_or_default();

  let png = spawn_blocking(move || draw_skin(renderer, &skin, slim, extruded, options))
    .await
    .map_err(|error| crate::error::Error::RenderPanicked(error.to_string()))??;

  Ok(png.into())
}

fn draw_skin(
  renderer: &SkinRenderer<NativeBackend>,
  skin: &[u8],
  slim: bool,
  extruded: bool,
  options: RenderOptions,
) -> Result<SkinRender> {
  let model_kind = if slim {
    ModelKind::Slim
  } else {
    ModelKind::Classic
  };

  let model_outer_layer = if extruded {
    ModelOuterLayer::D3
  } else {
    ModelOuterLayer::D2
  };

  let yaw = options.yaw.map(|yaw| yaw as f32);

  let model = Model::load(
    renderer,
    skin,
    model_kind,
    model_outer_layer,
    &ModelOptions {
      armor: options.armor.unwrap_or_default(),
      glint: options.glint.as_deref(),
      cape: options.cape.as_deref(),
      pose: options.pose.unwrap_or_default(),
    },
  )?;

  Ok(renderer.render(&model, yaw)?)
}
