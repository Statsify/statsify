mod bake;
mod error;
mod model;

pub use bake::{bake_quads, ModelQuads, Quad};
pub use error::Error;
pub use model::{GuiLight, Transform};

/// Model files by the names models give their parents, with `minecraft:` left off: `block/furnace`,
/// `pack:item/dagger`.
pub trait ModelSource {
  fn model(&self, name: &str) -> Option<&[u8]>;
}
