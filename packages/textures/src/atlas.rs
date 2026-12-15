use std::collections::{BTreeMap, BTreeSet};

use image::{imageops, RgbaImage};
use serde::Serialize;

use crate::glint;
use crate::inventory::CHEST_SCREEN;
use crate::items::{item_layers, ItemLayers, Layer};
use crate::pack::{namespaced, resource_id, without_namespace};
use crate::renderer::draw;
use crate::special::DEFAULT_SKIN;
use crate::textures::texture;
use crate::tint::TintSource;
use crate::tooltip::{load_names, name_keys};
use crate::{Error, ItemRenderer, ItemStack, Pack, PackStack, Result, Skins};

const ICON_SIZE: u32 = 16;

const PLAYER_HEAD: &str = "minecraft:player_head";

const PATTERN_FOLDERS: [(&str, &str); 2] = [
  ("minecraft:banner", "entity/banner/"),
  ("minecraft:shield", "entity/shield/"),
];

/// A sprite's place in the atlas: x, y, width and height.
type Rect = [u32; 4];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AtlasMap {
  scales: Vec<u32>,
  legacy_glint: bool,
  /// Each item's icon at each scale it's drawn at, smallest first.
  icons: BTreeMap<String, Vec<Rect>>,
  layers: BTreeMap<String, ItemLayers>,
  textures: BTreeMap<String, Rect>,
  names: BTreeMap<String, String>,
}

pub struct Atlas {
  pub image: RgbaImage,
  pub map: AtlasMap,
  pub skipped: Vec<String>,
}

fn pattern_folder(kind: &str) -> Option<&'static str> {
  PATTERN_FOLDERS
    .iter()
    .find(|(special, _)| *special == kind)
    .map(|(_, folder)| *folder)
}

/// Whether a layer looks different from stack to stack, so a page draws it instead of an icon.
fn reads_item(layer: &Layer) -> bool {
  let tinted = layer
    .tints
    .iter()
    .any(|tint| matches!(tint, TintSource::Dye(_) | TintSource::Potion(_)));

  let special = layer
    .special
    .as_ref()
    .is_some_and(|special| special.kind == PLAYER_HEAD || pattern_folder(&special.kind).is_some());

  tinted || special
}

impl ItemRenderer {
  /// Draws every item the packs define into one image: flat icons at scale 1, since a larger
  /// whole scale only repeats their texels, and the rest at each of `scales`.
  pub fn atlas(&self, scales: &[u32]) -> Result<Atlas> {
    let mut scales = scales.to_vec();
    scales.sort_unstable();
    scales.dedup();

    let stack = self.stack();
    let ids: BTreeSet<String> = stack
      .packs()
      .iter()
      .flat_map(Pack::paths)
      .filter_map(|path| resource_id(path, "items", ".json"))
      .collect();

    let mut icons = Vec::new();
    let mut layers = BTreeMap::new();
    let mut skipped = Vec::new();

    for id in &ids {
      match self.item_icons(id, &scales) {
        Ok((drawn, item_layers)) => {
          icons.extend(drawn.into_iter().map(|icon| (id, icon)));
          layers.extend(item_layers.map(|item_layers| (id.clone(), item_layers)));
        }
        Err(
          error @ (Error::UnsupportedModel { .. }
          | Error::MissingDefinition(_)
          | Error::MissingSkin(_)
          | Error::MissingTexture(_)),
        ) => skipped.push(format!("{id}: {error}")),
        Err(error) => return Err(error),
      }
    }

    let textures = self.atlas_textures(&layers)?;
    let sides: Vec<u32> = icons.iter().map(|(_, icon)| icon.width()).collect();
    let sizes: Vec<(u32, u32)> = textures.values().map(RgbaImage::dimensions).collect();
    let arrangement = arrange(&sides, &sizes);

    let mut image = RgbaImage::new(arrangement.width, arrangement.height);
    let mut icon_rects: BTreeMap<String, Vec<Rect>> = BTreeMap::new();
    let mut texture_rects = BTreeMap::new();

    for ((id, icon), [x, y]) in icons.iter().zip(arrangement.icons) {
      imageops::replace(&mut image, icon, i64::from(x), i64::from(y));
      let rect = [x, y, icon.width(), icon.height()];
      icon_rects.entry((*id).clone()).or_default().push(rect);
    }

    for ((id, texture), [x, y]) in textures.iter().zip(arrangement.textures) {
      imageops::replace(&mut image, texture, i64::from(x), i64::from(y));
      texture_rects.insert(id.clone(), [x, y, texture.width(), texture.height()]);
    }

    let map = AtlasMap {
      scales,
      legacy_glint: self.legacy_glint(),
      icons: icon_rects,
      layers,
      textures: texture_rects,
      names: names(stack, &ids)?,
    };

    Ok(Atlas {
      image,
      map,
      skipped,
    })
  }

  /// An item's icons, smallest first, and its layers when they read the stack.
  fn item_icons(&self, id: &str, scales: &[u32]) -> Result<(Vec<RgbaImage>, Option<ItemLayers>)> {
    let item = ItemStack {
      id: id.to_string(),
      ..ItemStack::default()
    };

    let item_layers = item_layers(self.stack(), id)?;
    let layers = item_layers.for_item(&item);
    let flat = layers
      .iter()
      .all(|layer| layer.model.generated && layer.special.is_none());

    let icons = (if flat { &[1] } else { scales })
      .iter()
      .map(|&scale| draw(self.stack(), layers, &item, scale, 0.0, &Skins::new()))
      .collect::<Result<_>>()?;

    let reads = item_layers.all().any(reads_item);
    Ok((icons, reads.then_some(item_layers)))
  }

  fn atlas_textures(
    &self,
    layers: &BTreeMap<String, ItemLayers>,
  ) -> Result<BTreeMap<String, RgbaImage>> {
    let stack = self.stack();
    let glint = glint::texture_id(self.legacy_glint());
    let mut ids = BTreeSet::from([CHEST_SCREEN, DEFAULT_SKIN, glint].map(namespaced));
    let mut folders = BTreeSet::new();

    for layer in layers.values().flat_map(ItemLayers::all) {
      match &layer.special {
        Some(special) => folders.extend(pattern_folder(&special.kind)),
        None => ids.extend(layer.texture_ids().iter().map(|id| namespaced(id))),
      }
    }

    let patterns = stack
      .packs()
      .iter()
      .flat_map(Pack::paths)
      .filter_map(|path| resource_id(path, "textures", ".png"))
      .filter(|id| {
        let path = without_namespace(id);
        folders.iter().any(|folder| path.starts_with(folder))
      });

    ids.extend(patterns);

    ids
      .into_iter()
      .map(|id| Ok((id.clone(), texture(stack, &id)?)))
      .collect()
  }
}

fn names(stack: &PackStack, ids: &BTreeSet<String>) -> Result<BTreeMap<String, String>> {
  let mut names = load_names(stack)?;

  Ok(
    ids
      .iter()
      .flat_map(|id| name_keys(id))
      .filter_map(|key| {
        let name = names.remove(&key)?;
        Some((key, name))
      })
      .collect(),
  )
}

struct Arrangement {
  icons: Vec<[u32; 2]>,
  textures: Vec<[u32; 2]>,
  width: u32,
  height: u32,
}

/// Places square icons in a grid per size, smallest first, then textures on shelves below them,
/// tallest first, in a sheet about as wide as it is tall. Corners come back in the order given.
fn arrange(icons: &[u32], textures: &[(u32, u32)]) -> Arrangement {
  let area: u64 = icons
    .iter()
    .map(|&side| (side, side))
    .chain(textures.iter().copied())
    .map(|(width, height)| u64::from(width) * u64::from(height))
    .sum();

  let widest = icons
    .iter()
    .copied()
    .chain(textures.iter().map(|&(width, _)| width))
    .max()
    .unwrap_or(0);

  let largest_icon = icons.iter().copied().max().unwrap_or(ICON_SIZE);
  let width = ((area as f64).sqrt().ceil() as u32)
    .max(widest)
    .next_multiple_of(largest_icon);

  let mut sides = icons.to_vec();
  sides.sort_unstable();
  sides.dedup();

  let mut top = 0;
  let mut icon_corners = vec![[0, 0]; icons.len()];

  for side in sides {
    let columns = width / side;
    let mut placed = 0;

    for (index, _) in icons.iter().enumerate().filter(|(_, &icon)| icon == side) {
      icon_corners[index] = [placed % columns * side, top + placed / columns * side];
      placed += 1;
    }

    top += placed.div_ceil(columns) * side;
  }

  let mut order: Vec<usize> = (0..textures.len()).collect();
  order.sort_by_key(|&index| std::cmp::Reverse(textures[index].1));

  let mut texture_corners = vec![[0, 0]; textures.len()];
  let (mut x, mut shelf) = (0, 0);

  for index in order {
    let (texture_width, texture_height) = textures[index];

    if x + texture_width > width {
      top += shelf;
      (x, shelf) = (0, 0);
    }

    texture_corners[index] = [x, top];
    x += texture_width;
    shelf = shelf.max(texture_height);
  }

  Arrangement {
    icons: icon_corners,
    textures: texture_corners,
    width,
    height: top + shelf,
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn arranges_sprites_without_overlap_inside_the_sheet() {
    let icons = [16, 48, 16, 32, 48, 16, 32];
    let textures = [(64, 64), (256, 256), (16, 32), (64, 32), (16, 16)];
    let arrangement = arrange(&icons, &textures);

    let rects: Vec<Rect> = icons
      .iter()
      .zip(&arrangement.icons)
      .map(|(&side, &[x, y])| [x, y, side, side])
      .chain(
        textures
          .iter()
          .zip(&arrangement.textures)
          .map(|(&(width, height), &[x, y])| [x, y, width, height]),
      )
      .collect();

    let overlap = |a: &Rect, b: &Rect| {
      a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
    };

    for (index, rect) in rects.iter().enumerate() {
      assert!(rect[0] + rect[2] <= arrangement.width);
      assert!(rect[1] + rect[3] <= arrangement.height);
      assert!(
        rects[index + 1..].iter().all(|other| !overlap(rect, other)),
        "{rect:?} overlaps"
      );
    }
  }
}
