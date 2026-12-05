#[cfg(not(target_arch = "wasm32"))]
use napi_derive::napi;
use serde::Deserialize;
use serde_json::{Map, Value};

#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
#[derive(Clone, Debug, Default, Deserialize)]
pub struct PotionEffect {
  pub id: String,
  pub amplifier: Option<u32>,
}

#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
#[derive(Clone, Debug, Deserialize)]
pub struct BannerLayer {
  pub pattern: String,
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "DyeColor"))]
  pub color: String,
}

/// An item in 26.3's terms.
#[cfg_attr(not(target_arch = "wasm32"), napi(object))]
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemStack {
  pub id: String,
  /// The item model definition to draw instead of the id's.
  pub item_model: Option<String>,
  /// Hypixel's 1.8.9 items carry this as `ExtraAttributes`.
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "Record<string, unknown>"))]
  pub custom_data: Option<Map<String, Value>>,
  pub count: Option<u32>,
  pub damage: Option<i32>,
  pub color: Option<u32>,
  pub effects: Option<Vec<PotionEffect>>,
  pub enchanted: Option<bool>,
  /// A skin's URL, whose PNG comes with the draw call.
  pub skin: Option<String>,
  /// Bottom layer first.
  pub patterns: Option<Vec<BannerLayer>>,
  /// Banners take their base color from their id.
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "DyeColor"))]
  pub base_color: Option<String>,
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "TextComponent"))]
  pub name: Option<Value>,
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "TextComponent[]"))]
  pub lore: Option<Vec<Value>>,
  #[cfg_attr(not(target_arch = "wasm32"), napi(ts_type = "TextComponent[]"))]
  pub tooltip: Option<Vec<Value>>,
  pub unbreakable: Option<bool>,
  pub hide_flags: Option<u32>,
}
