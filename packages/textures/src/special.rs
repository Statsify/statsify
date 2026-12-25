use std::f64::consts::PI;
use std::ops::Range;

use image::RgbaImage;

use crate::canvas::{canvas_rounded, read_png};
use crate::items::Special;
use crate::pack::split_id;
use crate::raster::{box_quads, transform_quads, Quad, Transformation, Vec3};
use crate::renderer::Skins;
use crate::textures::{texture, Source};
use crate::tint::dye_color;
use crate::{Error, ItemStack, Result};

/// Quads drawn together over their own depth buffer.
pub(crate) struct Pass {
  pub textures: Vec<RgbaImage>,
  pub tints: Vec<u32>,
  pub quads: Vec<Quad>,
}

impl Pass {
  fn from_boxes(texture: RgbaImage, parts: &[(Vec3, Vec3, [f64; 2])]) -> Self {
    let quads = parts
      .iter()
      .flat_map(|&(origin, size, uv)| box_quads(origin, size, uv, &texture, 0.0))
      .collect();

    Self {
      textures: vec![texture],
      tints: Vec::new(),
      quads,
    }
  }
}

/// Mob heads and their textures, and whether the texture has a hat layer.
const HEADS: [(&str, &str, bool); 4] = [
  ("skeleton", "entity/skeleton/skeleton", false),
  ("wither_skeleton", "entity/skeleton/wither_skeleton", false),
  ("creeper", "entity/creeper/creeper", false),
  ("zombie", "entity/zombie/zombie", true),
];

pub(crate) const DEFAULT_SKIN: &str = "entity/player/wide/steve";

/// Part of a skin's image.
struct Region {
  columns: Range<u32>,
  rows: Range<u32>,
}

impl Region {
  fn contains(&self, x: u32, y: u32) -> bool {
    self.columns.contains(&x) && self.rows.contains(&y)
  }
}

const HEAD_BASE: Region = Region {
  columns: 0..32,
  rows: 0..16,
};

const OLD_HAT: Region = Region {
  columns: 32..64,
  rows: 0..32,
};

const HEAD: (Vec3, Vec3) = ([-4.0, -8.0, -4.0], [8.0, 8.0, 8.0]);

const BANNER_FLAG: (Vec3, Vec3) = ([-10.0, 0.0, -2.0], [20.0, 40.0, 1.0]);
const SHIELD_PLATE: (Vec3, Vec3) = ([-6.0, -11.0, -2.0], [12.0, 22.0, 1.0]);

/// A banner in a slot has its flag at the start of its wave.
fn flag_pose() -> Transformation {
  let tilt = (-0.0125 + 0.01) * PI;

  Transformation {
    left_rotation: [(tilt / 2.0).sin(), 0.0, 0.0, (tilt / 2.0).cos()],
    translation: [0.0, -44.0 / 16.0, 0.0],
    ..Transformation::default()
  }
}

fn entity_texture(folder: &str, id: &str) -> String {
  let (namespace, name) = split_id(id);
  format!("{namespace}:entity/{folder}/{name}")
}

pub(crate) fn passes(
  source: &impl Source,
  special: &Special,
  item: &ItemStack,
  skins: &Skins,
) -> Result<Vec<Pass>> {
  let mut passes = match (special.kind.as_str(), &special.texture, &special.color) {
    ("minecraft:chest", Some(texture), _) => vec![chest(source, texture)?],
    ("minecraft:shulker_box", Some(texture), _) => vec![shulker_box(source, texture)?],
    ("minecraft:banner", _, Some(color)) => banner(source, color, item)?,
    ("minecraft:shield", ..) => shield(source, item)?,
    ("minecraft:player_head", ..) => vec![player_head(source, item, skins)?],
    ("minecraft:head", ..) => vec![mob_head(source, special, item)?],
    _ => return Err(unsupported(special, item)),
  };

  for pass in &mut passes {
    transform_quads(&mut pass.quads, &special.transformation);
  }

  Ok(passes)
}

fn unsupported(special: &Special, item: &ItemStack) -> Error {
  let kind = &special.kind;

  Error::UnsupportedModel {
    item: item.id.clone(),
    model: match &special.variant {
      Some(variant) => format!("{variant} {kind}"),
      None => kind.clone(),
    },
  }
}

fn chest(source: &impl Source, id: &str) -> Result<Pass> {
  Ok(Pass::from_boxes(
    texture(source, &entity_texture("chest", id))?,
    &[
      ([1.0, 0.0, 1.0], [14.0, 10.0, 14.0], [0.0, 19.0]),
      ([1.0, 9.0, 1.0], [14.0, 5.0, 14.0], [0.0, 0.0]),
      ([7.0, 7.0, 15.0], [2.0, 4.0, 1.0], [0.0, 0.0]),
    ],
  ))
}

fn shulker_box(source: &impl Source, id: &str) -> Result<Pass> {
  Ok(Pass::from_boxes(
    texture(source, &entity_texture("shulker", id))?,
    &[
      ([-8.0, 16.0, -8.0], [16.0, 8.0, 16.0], [0.0, 28.0]),
      ([-8.0, 8.0, -8.0], [16.0, 12.0, 16.0], [0.0, 0.0]),
    ],
  ))
}

fn banner(source: &impl Source, color: &str, item: &ItemStack) -> Result<Vec<Pass>> {
  let mut pole = Pass::from_boxes(
    texture(source, "entity/banner/banner_base")?,
    &[
      ([-1.0, -42.0, -1.0], [2.0, 42.0, 2.0], [44.0, 0.0]),
      ([-10.0, -44.0, -1.0], [20.0, 2.0, 2.0], [0.0, 42.0]),
    ],
  );

  pole.quads.extend(banner_flag(&pole.textures[0]));

  let mut passes = vec![pole];
  passes.extend(patterns(source, "banner", color, item, banner_flag)?);

  Ok(passes)
}

fn banner_flag(texture: &RgbaImage) -> Vec<Quad> {
  let mut quads = box_quads(BANNER_FLAG.0, BANNER_FLAG.1, [0.0; 2], texture, 0.0);
  transform_quads(&mut quads, &flag_pose());
  quads
}

fn shield(source: &impl Source, item: &ItemStack) -> Result<Vec<Pass>> {
  let has_patterns = item.patterns.as_ref().is_some_and(|p| !p.is_empty());

  // A shield with only patterns has a white base under them
  let color = match item.base_color.as_deref() {
    None if has_patterns => Some("white"),
    color => color,
  };

  let base = match color {
    Some(_) => "entity/shield/shield_base",
    None => "entity/shield/shield_base_nopattern",
  };

  let mut handle = Pass::from_boxes(
    texture(source, base)?,
    &[([-1.0, -3.0, -1.0], [2.0, 6.0, 6.0], [26.0, 0.0])],
  );

  handle.quads.extend(shield_plate(&handle.textures[0]));

  let mut passes = vec![handle];

  if let Some(color) = color {
    passes.extend(patterns(source, "shield", color, item, shield_plate)?);
  }

  Ok(passes)
}

fn shield_plate(texture: &RgbaImage) -> Vec<Quad> {
  box_quads(SHIELD_PLATE.0, SHIELD_PLATE.1, [0.0; 2], texture, 0.0)
}

fn player_head(source: &impl Source, item: &ItemStack, skins: &Skins) -> Result<Pass> {
  let skin = match &item.skin {
    Some(url) => skin(skins, url)?,
    None => texture(source, DEFAULT_SKIN)?,
  };

  Ok(head(skin, true))
}

fn mob_head(source: &impl Source, special: &Special, item: &ItemStack) -> Result<Pass> {
  let mob = special.variant.as_deref();

  match HEADS.iter().find(|(name, ..)| Some(*name) == mob) {
    Some(&(_, id, hat)) => Ok(head(texture(source, id)?, hat)),
    None => Err(unsupported(special, item)),
  }
}

fn head(texture: RgbaImage, hat: bool) -> Pass {
  let mut quads = box_quads(HEAD.0, HEAD.1, [0.0, 0.0], &texture, 0.0);

  if hat {
    quads.extend(box_quads(HEAD.0, HEAD.1, [32.0, 0.0], &texture, 0.25));
  }

  Pass {
    textures: vec![texture],
    tints: Vec::new(),
    quads,
  }
}

/// The base color and each pattern as passes of their own, or they'd lose depth ties and stripe.
fn patterns(
  source: &impl Source,
  folder: &str,
  base: &str,
  item: &ItemStack,
  part: impl Fn(&RgbaImage) -> Vec<Quad>,
) -> Result<Vec<Pass>> {
  let mut layers = vec![("minecraft:base", base)];
  let mut passes = Vec::new();

  for layer in item.patterns.iter().flatten() {
    layers.push((&layer.pattern, &layer.color));
  }

  for (pattern, color) in layers {
    let texture = texture(source, &entity_texture(folder, pattern))?;
    let mut quads = part(&texture);

    for quad in &mut quads {
      quad.tint = Some(0);
    }

    passes.push(Pass {
      textures: vec![texture],
      tints: vec![dye_color(color)?],
      quads,
    });
  }

  Ok(passes)
}

fn skin(skins: &Skins, url: &str) -> Result<RgbaImage> {
  let png = skins
    .get(url)
    .ok_or_else(|| Error::MissingSkin(url.to_string()))?;
  let mut skin = read_png(png)?;

  // The game drops an old 64 × 32 skin's hat when none of it is see-through
  if skin.height() == 32 {
    let mut pixels = skin.enumerate_pixels();

    if pixels.all(|(x, y, pixel)| pixel[3] >= 128 || !OLD_HAT.contains(x, y)) {
      set_alpha(&mut skin, OLD_HAT, 0);
    }
  }

  // The game draws the head's base layer opaque
  set_alpha(&mut skin, HEAD_BASE, u8::MAX);

  Ok(canvas_rounded(skin))
}

fn set_alpha(image: &mut RgbaImage, region: Region, alpha: u8) {
  for (x, y, pixel) in image.enumerate_pixels_mut() {
    if region.contains(x, y) {
      pixel[3] = alpha;
    }
  }
}
