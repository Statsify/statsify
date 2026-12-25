#[cfg(all(feature = "gpu", not(target_arch = "wasm32")))]
mod buffer_dimensions;
#[cfg(feature = "gpu")]
pub mod camera;
#[cfg(feature = "gpu")]
mod error;
pub mod geometry;
#[cfg(feature = "gpu")]
mod instance;
#[cfg(feature = "gpu")]
mod light;
#[cfg(feature = "gpu")]
pub mod material;
#[cfg(feature = "gpu")]
pub mod mesh;
#[cfg(feature = "gpu")]
pub mod renderer;
#[cfg(feature = "gpu")]
pub mod texture;

#[cfg(feature = "gpu")]
pub use error::*;

/// The highest alpha 1.8's item alpha test at 0.1 hides.
pub const ALPHA_CUTOFF: u8 = 25;
