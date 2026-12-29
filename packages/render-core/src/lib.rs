#[cfg(not(target_arch = "wasm32"))]
mod buffer_dimensions;
pub mod camera;
mod error;
pub mod geometry;
mod instance;
mod light;
pub mod material;
pub mod mesh;
pub mod renderer;
mod texture;

pub use error::*;

/// The highest alpha 1.8's item alpha test at 0.1 hides.
pub const ALPHA_CUTOFF: u8 = 25;
