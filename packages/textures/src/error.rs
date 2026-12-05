#[derive(Debug, thiserror::Error)]
pub enum Error {
  #[error("{0} has no assets folder")]
  NoAssets(String),

  #[error("{0} need a 26.3 pack in the stack")]
  NoModernPack(String),

  #[error("{path} isn't valid JSON: {reason}")]
  InvalidJson { path: String, reason: String },

  #[error("{0} isn't a PNG")]
  InvalidPng(String),

  #[error("The texture {0} isn't in the pack")]
  MissingTexture(String),

  #[error("{0} isn't a nine-slice sprite")]
  InvalidSprite(String),

  #[error("{path}'s borders don't fit in {width} × {height}")]
  SpriteTooLarge {
    path: String,
    width: u32,
    height: u32,
  },

  #[error("The animation of {path} is invalid: {reason}")]
  InvalidAnimation { path: String, reason: String },

  #[error("{0} has no item model definition")]
  MissingDefinition(String),

  #[error("{item}'s item model definition is invalid: {reason}")]
  InvalidDefinition { item: String, reason: String },

  #[error("{item} uses a {model} model, which isn't supported yet")]
  UnsupportedModel { item: String, model: String },

  #[error("No color for {0}")]
  UnknownColor(String),

  #[error("Drawing {0} needs its skin")]
  MissingSkin(String),

  #[error("No pack has {0}")]
  MissingFile(String),

  #[error("The packs have no English name for {0}")]
  MissingName(String),

  #[error("The packs' default font is invalid: {0}")]
  Font(String),

  #[error("An atlas needs scales from 1 up, not {0:?}")]
  InvalidScales(Vec<u32>),

  #[error(transparent)]
  Model(#[from] statsify_minecraft_models::Error),

  #[error(transparent)]
  Image(#[from] image::ImageError),

  #[error(transparent)]
  Zip(#[from] zip::result::ZipError),

  #[error(transparent)]
  Io(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, Error>;

#[cfg(not(target_arch = "wasm32"))]
impl From<Error> for napi::Error {
  fn from(value: Error) -> Self {
    Self::new(
      napi::Status::GenericFailure,
      format!("TexturesError: {value}"),
    )
  }
}
