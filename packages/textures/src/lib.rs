#![deny(clippy::disallowed_methods)]

//! Draws Minecraft items from resource packs: flat and 3D models with their tints, the
//! enchantment glint, animated textures, and the models 26.3 draws in code (chests, shulker boxes,
//! banners, shields and heads). Draws inventories and item tooltips around them, with the packs'
//! font.
//!
//! A [`PackStack`] layers packs as the game does, lowest priority first. It needs a 26.3 pack,
//! which has the item model definitions; older packs load into 26.3's layout and retexture it.
//!
//! [`render_flat_icon`] draws 1.8's icons flat, straight from 1.8's textures, with no stack.

mod atlas;
mod canvas;
mod error;
mod flat;
mod glint;
mod inventory;
mod item_stack;
mod items;
mod legacy;
#[cfg(not(target_arch = "wasm32"))]
mod native;
mod pack;
mod raster;
mod renderer;
mod snbt;
mod special;
mod text;
mod textures;
mod tint;
mod tooltip;

pub use atlas::Atlas;
pub use error::{Error, Result};
pub use flat::{render_flat_icon, Colormap, FlatIcon, FlatLayer, FlatTint};
pub use inventory::{InventoryLayout, InventoryRenderer, InventorySize, LAYOUTS, TITLE_ORIGIN};
pub use item_stack::{BannerLayer, ItemStack, PotionEffect};
pub use legacy::{legacy_name, max_damage};
#[cfg(not(target_arch = "wasm32"))]
pub use native::{read_zip_file, render_legacy_tooltip_background};
pub use pack::{asset_path, namespaced, without_namespace, Layout, Pack, PackStack};
pub use renderer::{ItemRenderer, Skins};
pub use tooltip::legacy_tooltip_background;
