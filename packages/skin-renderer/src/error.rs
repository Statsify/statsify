#[derive(Debug, thiserror::Error)]
pub enum Error {
  #[error("The provided image is not a valid skin texture")]
  InvalidSkinTexture,

  #[cfg(not(target_arch = "wasm32"))]
  #[error("A model on a player bone needs a player")]
  MissingPlayer,

  #[cfg(not(target_arch = "wasm32"))]
  #[error("The scene has nothing visible to frame")]
  NothingToFrame,

  #[error("Enchanted armor needs a glint texture")]
  MissingGlint,

  #[error(transparent)]
  Image(#[from] image::ImageError),

  #[error(transparent)]
  RequestDevice(#[from] wgpu::RequestDeviceError),

  #[error(transparent)]
  Poll(#[from] wgpu::PollError),

  #[error(transparent)]
  MapRange(#[from] wgpu::MapRangeError),

  #[error("Instance did not provide any adapters")]
  MissingAdapter,

  #[error(transparent)]
  CreateSurface(#[from] wgpu::CreateSurfaceError),

  #[cfg(not(target_arch = "wasm32"))]
  #[error(transparent)]
  Model(#[from] statsify_minecraft_models::Error),

  #[cfg(target_arch = "wasm32")]
  #[error("Failed to access canvas")]
  CanvasNotFound,

  #[cfg(target_arch = "wasm32")]
  #[error("Failed to create window")]
  WindowCreationFailed(#[from] winit::error::OsError),
}

pub type Result<T> = std::result::Result<T, Error>;

#[cfg(not(target_arch = "wasm32"))]
impl From<Error> for napi::Error {
  fn from(value: Error) -> Self {
    Self::new(
      napi::Status::GenericFailure,
      format!("SkinRendererError: {value}"),
    )
  }
}
