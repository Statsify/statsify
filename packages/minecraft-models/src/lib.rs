//! Reads Minecraft 26.3 and 1.8 JSON models into the faces they are drawn from.

mod animation;
mod bake;
mod error;
mod legacy;
mod model;
mod texture;

pub use bake::{bake_quads, ModelQuads, Quad};
pub use error::Error;
pub use legacy::{bake_model, BakedModel, Pack, UNITS_PER_BLOCK};
pub use model::{Display, GuiLight, Transform};
pub use texture::load_texture;

/// Model files by the names models give their parents, with `minecraft:` left off: `block/furnace`,
/// `pack:item/dagger`.
pub trait ModelSource {
  fn model(&self, name: &str) -> Option<&[u8]>;
}
