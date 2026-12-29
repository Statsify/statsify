use napi_derive::napi;
use serde::Deserialize;
use serde_json::{Map, Value};

#[napi(object)]
#[derive(Clone, Debug, Default)]
pub struct PotionEffect {
  pub id: String,
  pub amplifier: Option<u32>,
}

#[napi(string_enum = "snake_case")]
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DyeColor {
  White,
  Orange,
  Magenta,
  LightBlue,
  Yellow,
  Lime,
  Pink,
  Gray,
  LightGray,
  Cyan,
  Purple,
  Blue,
  Brown,
  Green,
  Red,
  Black,
}

impl DyeColor {
  pub(crate) fn rgb(self) -> u32 {
    match self {
      Self::White => 0xf9fffe,
      Self::Orange => 0xf9801d,
      Self::Magenta => 0xc74ebd,
      Self::LightBlue => 0x3ab3da,
      Self::Yellow => 0xfed83d,
      Self::Lime => 0x80c71f,
      Self::Pink => 0xf38baa,
      Self::Gray => 0x474f52,
      Self::LightGray => 0x9d9d97,
      Self::Cyan => 0x169c9c,
      Self::Purple => 0x8932b8,
      Self::Blue => 0x3c44aa,
      Self::Brown => 0x835432,
      Self::Green => 0x5e7c16,
      Self::Red => 0xb02e26,
      Self::Black => 0x1d1d21,
    }
  }
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct BannerLayer {
  pub pattern: String,
  pub color: DyeColor,
}

#[napi(object)]
#[derive(Clone, Debug, Default)]
pub struct ItemStack {
  pub id: String,
  /// The item model definition to draw instead of the id's.
  pub item_model: Option<String>,
  /// Hypixel's 1.8.9 items carry this as `ExtraAttributes`.
  #[napi(ts_type = "Record<string, unknown>")]
  pub custom_data: Option<Map<String, Value>>,
  pub damage: Option<i32>,
  pub color: Option<u32>,
  pub effects: Option<Vec<PotionEffect>>,
  pub enchanted: Option<bool>,
  /// A skin's URL, whose PNG comes with the draw call.
  pub skin: Option<String>,
  /// A banner's, bottom layer first.
  pub patterns: Option<Vec<BannerLayer>>,
  pub name: Option<String>,
  pub lore: Option<Vec<String>>,
  pub tooltip: Option<Vec<String>>,
  pub unbreakable: Option<bool>,
  /// 1.8's `HideFlags`.
  pub hide_flags: Option<u32>,
}
