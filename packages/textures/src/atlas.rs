use std::collections::{BTreeMap, BTreeSet};

use image::{imageops, RgbaImage};
use serde::{Deserialize, Serialize};

use crate::canvas::{draw_over, read_png};
use crate::glint::{Glint, GLINT};
use crate::inventory::{background, draw_slots};
use crate::items::{resolve, Layer};
use crate::pack::{namespaced, parse_json, resource_id, without_namespace};
use crate::raster::ICON_SIZE;
use crate::renderer::draw;
use crate::special::DEFAULT_SKIN;
use crate::textures::Source;
use crate::tint::TintSource;
use crate::tooltip::{name_keys, tooltip_lines, Names};
use crate::{Error, InventorySize, ItemRenderer, ItemStack, PackStack, Result, Skins};

/// The sizes a page draws at, for icons that aren't flat.
const ICON_SCALES: [u32; 2] = [2, 3];

const CHEST_SCREEN: &str = "minecraft:gui/container/generic_54";
const NAMES: &str = "assets/minecraft/lang/en_us.json";

const PLAYER_HEAD: &str = "minecraft:player_head";

const BANNER: &str = "minecraft:banner";
const BANNER_PATTERNS: &str = "entity/banner/";

/// A sprite's place in the atlas: x, y, width and height.
type Rect = [u32; 4];

#[derive(Serialize, Deserialize)]
pub struct AtlasMap {
  /// Each item's icon at each scale it's drawn at, smallest first.
  icons: BTreeMap<String, Vec<Rect>>,
  layers: BTreeMap<String, Vec<Layer>>,
  textures: BTreeMap<String, Rect>,
  names: BTreeMap<String, String>,
}

pub struct Atlas {
  pub image: RgbaImage,
  pub map: AtlasMap,
  pub skipped: Vec<String>,
}

/// Draws items and inventories from an atlas: most items as an icon cut from it, and those that
/// look different from stack to stack from its layers and textures.
pub struct AtlasRenderer {
  image: RgbaImage,
  icons: BTreeMap<String, Vec<Rect>>,
  layers: BTreeMap<String, Vec<Layer>>,
  textures: BTreeMap<String, Rect>,
  names: Names,
  chest_screen: RgbaImage,
  glint: Glint,
}

impl AtlasRenderer {
  /// Reads an atlas from the JSON and PNG the Node binding's `atlas` made.
  pub fn load(json: &str, png: &[u8]) -> Result<Self> {
    let AtlasMap {
      icons,
      layers,
      textures,
      names,
    } = parse_json(json.as_bytes(), "the atlas")?;

    // decode_png would round these pixels a second time
    let image = read_png(png)?;

    Ok(Self {
      chest_screen: sprite(&image, &textures, CHEST_SCREEN)?,
      glint: Glint::new(sprite(&image, &textures, GLINT)?),
      names: names.into_iter().collect(),
      image,
      icons,
      layers,
      textures,
    })
  }

  pub fn render(
    &self,
    item: &ItemStack,
    scale: u32,
    tick: u32,
    skins: &Skins,
  ) -> Result<RgbaImage> {
    let id = namespaced(item.model_id());

    let mut icon = match self.layers.get(&id) {
      Some(layers) => draw(self, layers, item, scale, skins)?,
      None => self.icon(&id, scale)?,
    };

    if item.enchanted == Some(true) {
      self.glint.draw(&mut icon, tick);
    }

    Ok(icon)
  }

  /// Whether the atlas has the item, which its build leaves out when it can't draw it.
  pub fn has(&self, item: &ItemStack) -> bool {
    let id = namespaced(item.model_id());
    self.layers.contains_key(&id) || self.icons.contains_key(&id)
  }

  pub fn render_inventory(
    &self,
    slots: &[Option<ItemStack>],
    size: &InventorySize,
    tick: u32,
    skins: &Skins,
  ) -> Result<RgbaImage> {
    let mut canvas = background(&self.chest_screen, size);
    self.draw_slots(&mut canvas, slots, size, tick, skins)?;
    Ok(canvas)
  }

  pub fn draw_slots(
    &self,
    canvas: &mut RgbaImage,
    slots: &[Option<ItemStack>],
    size: &InventorySize,
    tick: u32,
    skins: &Skins,
  ) -> Result<()> {
    draw_slots(canvas, slots, size, |item| {
      self.render(item, size.scale, tick, skins)
    })
  }

  pub fn tooltip_lines(&self, item: &ItemStack) -> Result<Vec<String>> {
    tooltip_lines(item, &self.names)
  }

  fn icon(&self, id: &str, scale: u32) -> Result<RgbaImage> {
    let missing = || Error::NotInAtlas(id.to_string());
    let rects = self.icons.get(id).ok_or_else(missing)?;
    let side = ICON_SIZE * scale;

    let [x, y, width, height] = rects
      .iter()
      .find(|rect| rect[2] == side)
      .or(rects.last())
      .copied()
      .ok_or_else(missing)?;

    let mut icon = RgbaImage::new(side, side);
    let drawn = imageops::crop_imm(&self.image, x, y, width, height).to_image();
    draw_over(&mut icon, &drawn);

    Ok(icon)
  }
}

impl Source for AtlasRenderer {
  fn texture(&self, id: &str) -> Result<RgbaImage> {
    sprite(&self.image, &self.textures, id)
  }
}

fn sprite(image: &RgbaImage, textures: &BTreeMap<String, Rect>, id: &str) -> Result<RgbaImage> {
  let id = namespaced(id);
  let &[x, y, width, height] = textures.get(&id).ok_or(Error::NotInAtlas(id))?;
  Ok(imageops::crop_imm(image, x, y, width, height).to_image())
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
    .is_some_and(|special| [PLAYER_HEAD, BANNER].contains(&special.kind.as_str()));

  tinted || special
}

impl ItemRenderer {
  /// Draws every item the packs define into one image: flat icons once, 16 pixels wide, and the
  /// rest at each of `ICON_SCALES`.
  pub fn atlas(&self) -> Result<Atlas> {
    let stack = self.stack();
    let paths = stack.paths();
    let ids: BTreeSet<_> = paths
      .filter_map(|path| resource_id(path, "items", ".json"))
      .collect();

    let mut icons = Vec::new();
    let mut layers = BTreeMap::new();
    let mut skipped = Vec::new();

    for id in &ids {
      match self.item_icons(id) {
        Ok((drawn, item_layers)) => {
          icons.extend(drawn.into_iter().map(|icon| (id, icon)));
          layers.extend(item_layers.map(|item_layers| (id.clone(), item_layers)));
        }
        Err(error @ (Error::UnsupportedModel { .. } | Error::MissingTexture(_))) => {
          skipped.push(format!("{id}: {error}"))
        }
        Err(error) => return Err(error),
      }
    }

    let textures = self.atlas_textures(&layers)?;
    let sprites = icons.iter().map(|(_, icon)| icon).chain(textures.values());
    let sizes: Vec<_> = sprites.clone().map(RgbaImage::dimensions).collect();
    let (corners, (width, height)) = arrange(&sizes);

    let mut image = RgbaImage::new(width, height);

    for (sprite, &[x, y]) in sprites.zip(&corners) {
      imageops::replace(&mut image, sprite, i64::from(x), i64::from(y));
    }

    let mut rects = corners
      .into_iter()
      .zip(sizes)
      .map(|([x, y], (width, height))| [x, y, width, height]);

    let mut icon_rects: BTreeMap<String, Vec<Rect>> = BTreeMap::new();

    for ((id, _), rect) in icons.iter().zip(rects.by_ref()) {
      icon_rects.entry((*id).clone()).or_default().push(rect);
    }

    let texture_rects = textures.into_keys().zip(rects).collect();

    let map = AtlasMap {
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

  /// An item's icons, smallest first, or its layers when they read the stack.
  fn item_icons(&self, id: &str) -> Result<(Vec<RgbaImage>, Option<Vec<Layer>>)> {
    let item = ItemStack {
      id: id.to_string(),
      ..ItemStack::default()
    };

    let layers = resolve(self.stack(), &item)?;
    let flat = layers
      .iter()
      .all(|layer| layer.model.generated && layer.special.is_none());

    let icons = (if flat { &[1][..] } else { &ICON_SCALES })
      .iter()
      .map(|&scale| draw(self.stack(), &layers, &item, scale, &Skins::new()))
      .collect::<Result<_>>()?;

    // Drawn either way, so the atlas skips an item it can't draw
    if layers.iter().any(reads_item) {
      return Ok((Vec::new(), Some(layers)));
    }

    Ok((icons, None))
  }

  fn atlas_textures(
    &self,
    layers: &BTreeMap<String, Vec<Layer>>,
  ) -> Result<BTreeMap<String, RgbaImage>> {
    let stack = self.stack();
    let mut ids = BTreeSet::from([CHEST_SCREEN, DEFAULT_SKIN, GLINT].map(namespaced));

    for layer in layers.values().flatten() {
      ids.extend(layer.model.textures.iter().map(|id| namespaced(id)));
    }

    let textures = stack
      .paths()
      .filter_map(|path| resource_id(path, "textures", ".png"));

    ids.extend(textures.filter(|id| without_namespace(id).starts_with(BANNER_PATTERNS)));

    ids
      .into_iter()
      .map(|id| Ok((id.clone(), stack.texture(&id)?)))
      .collect()
  }
}

fn names(stack: &PackStack, ids: &BTreeSet<String>) -> Result<BTreeMap<String, String>> {
  let mut names = Names::new();

  for file in stack.all(NAMES) {
    names.extend(parse_json::<Names>(file, NAMES)?);
  }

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

/// Places sprites on shelves, tallest first, in a sheet about as wide as it is tall. Returns their
/// corners in the order given, then the sheet's width and height.
fn arrange(sizes: &[(u32, u32)]) -> (Vec<[u32; 2]>, (u32, u32)) {
  let area: u64 = sizes
    .iter()
    .map(|&(width, height)| u64::from(width) * u64::from(height))
    .sum();

  let widest = sizes.iter().map(|&(width, _)| width).max().unwrap_or(0);
  let sheet_width = ((area as f64).sqrt().ceil() as u32).max(widest);

  let mut order: Vec<usize> = (0..sizes.len()).collect();
  order.sort_by_key(|&index| std::cmp::Reverse(sizes[index].1));

  let mut corners = vec![[0, 0]; sizes.len()];
  let (mut x, mut top, mut shelf) = (0, 0, 0);

  for index in order {
    let (width, height) = sizes[index];

    if x + width > sheet_width {
      top += shelf;
      (x, shelf) = (0, 0);
    }

    corners[index] = [x, top];
    x += width;
    shelf = shelf.max(height);
  }

  (corners, (sheet_width, top + shelf))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn arranges_sprites_without_overlap_inside_the_sheet() {
    let sizes = [
      (16, 16),
      (48, 48),
      (32, 32),
      (64, 64),
      (256, 256),
      (16, 32),
      (64, 32),
      (16, 16),
    ];
    let (corners, (width, height)) = arrange(&sizes);

    let rects: Vec<Rect> = sizes
      .iter()
      .zip(corners)
      .map(|(&(width, height), [x, y])| [x, y, width, height])
      .collect();

    let overlap = |a: &Rect, b: &Rect| {
      a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
    };

    for (index, rect) in rects.iter().enumerate() {
      assert!(rect[0] + rect[2] <= width);
      assert!(rect[1] + rect[3] <= height);
      assert!(
        rects[index + 1..].iter().all(|other| !overlap(rect, other)),
        "{rect:?} overlaps"
      );
    }
  }
}
