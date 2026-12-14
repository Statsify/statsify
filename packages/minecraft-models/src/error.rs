#[derive(Debug, thiserror::Error)]
pub enum Error {
  #[error("The pack has no model named {0}")]
  MissingModel(String),

  #[error("The model {name} is invalid: {reason}")]
  InvalidModel { name: String, reason: String },
}
