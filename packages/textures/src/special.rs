use std::f64::consts::PI;

use image::RgbaImage;

use crate::canvas::{canvas_rounded, read_png};
use crate::items::Special;
use crate::raster::{box_quads, transform_quads, Quad, Transformation, Vec3};
use crate::renderer::Skins;
use crate::textures::texture;
use crate::tint::dye_color;
use crate::{Error, ItemStack, PackStack, Result};

/// Quads drawn together over their own depth buffer.
pub(crate) struct Pass {
  pub textures: Vec<RgbaImage>,
  pub tints: Vec<u32>,
  pub quads: Vec<Quad>,
}

impl Pass {
  fn from_boxes(texture: RgbaImage, parts: &[(Vec3, Vec3, [f64; 2])], inflate: f64) -> Self {
    let quads = parts
      .iter()
      .flat_map(|&(origin, size, uv)| box_quads(origin, size, uv, (0, &texture), inflate))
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

const DEFAULT_SKIN: &str = "entity/player/wide/steve";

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
  let (namespace, name) = id.split_once(':').unwrap_or(("minecraft", id));
  format!("{namespace}:entity/{folder}/{name}")
}

pub(crate) fn passes(
  stack: &PackStack,
  special: &Special,
  item: &ItemStack,
  skins: &Skins,
) -> Result<Vec<Pass>> {
  let entity = |folder: &str, id: &str| texture(stack, &entity_texture(folder, id));

  let mut passes = match (special.kind.as_str(), &special.texture, &special.color) {
    ("minecraft:chest", Some(texture), _) => vec![Pass::from_boxes(
      entity("chest", texture)?,
      &[
        ([1.0, 0.0, 1.0], [14.0, 10.0, 14.0], [0.0, 19.0]),
        ([1.0, 9.0, 1.0], [14.0, 5.0, 14.0], [0.0, 0.0]),
        ([7.0, 7.0, 15.0], [2.0, 4.0, 1.0], [0.0, 0.0]),
      ],
      0.0,
    )],

    ("minecraft:shulker_box", Some(texture), _) => vec![Pass::from_boxes(
      entity("shulker", texture)?,
      &[
        ([-8.0, 16.0, -8.0], [16.0, 8.0, 16.0], [0.0, 28.0]),
        ([-8.0, 8.0, -8.0], [16.0, 12.0, 16.0], [0.0, 0.0]),
      ],
      0.0,
    )],

    ("minecraft:banner", _, Some(color)) => {
      let pose = flag_pose();
      let flag = |pass: &mut Pass| {
        let mut quads = box_quads(
          BANNER_FLAG.0,
          BANNER_FLAG.1,
          [0.0; 2],
          (0, &pass.textures[0]),
          0.0,
        );
        transform_quads(&mut quads, &pose);
        pass.quads.extend(quads);
      };

      let mut pole = Pass::from_boxes(
        texture(stack, "entity/banner/banner_base")?,
        &[
          ([-1.0, -42.0, -1.0], [2.0, 42.0, 2.0], [44.0, 0.0]),
          ([-10.0, -44.0, -1.0], [20.0, 2.0, 2.0], [0.0, 42.0]),
        ],
        0.0,
      );

      flag(&mut pole);
      let mut passes = vec![pole];
      passes.extend(patterns(stack, "banner", color, item, flag)?);
      passes
    }

    // A shield with only patterns has a white base under them
    ("minecraft:shield", ..) => {
      let patterned =
        item.base_color.is_some() || item.patterns.as_ref().is_some_and(|p| !p.is_empty());
      let plate = |pass: &mut Pass| {
        let quads = box_quads(
          SHIELD_PLATE.0,
          SHIELD_PLATE.1,
          [0.0; 2],
          (0, &pass.textures[0]),
          0.0,
        );
        pass.quads.extend(quads);
      };

      let base = if patterned {
        "entity/shield/shield_base"
      } else {
        "entity/shield/shield_base_nopattern"
      };

      let mut handle = Pass::from_boxes(
        texture(stack, base)?,
        &[([-1.0, -3.0, -1.0], [2.0, 6.0, 6.0], [26.0, 0.0])],
        0.0,
      );

      plate(&mut handle);
      let mut passes = vec![handle];

      if patterned {
        let color = item.base_color.as_deref().unwrap_or("white");
        passes.extend(patterns(stack, "shield", color, item, plate)?);
      }

      passes
    }

    (kind, ..) => {
      let head = match kind {
        "minecraft:player_head" => Some((None, true)),
        "minecraft:head" => HEADS
          .iter()
          .find(|(mob, ..)| Some(*mob) == special.variant.as_deref())
          .map(|&(_, texture, hat)| (Some(texture), hat)),
        _ => None,
      };

      let Some((mob, hat)) = head else {
        let model = match &special.variant {
          Some(variant) => format!("{variant} {kind}"),
          None => kind.to_string(),
        };

        return Err(Error::UnsupportedModel {
          item: item.id.clone(),
          model,
        });
      };

      let skin = match (mob, &item.skin) {
        (None, Some(url)) => skin(skins, url)?,
        (mob, _) => texture(stack, mob.unwrap_or(DEFAULT_SKIN))?,
      };

      let mut quads = box_quads(HEAD.0, HEAD.1, [0.0, 0.0], (0, &skin), 0.0);

      if hat {
        quads.extend(box_quads(HEAD.0, HEAD.1, [32.0, 0.0], (0, &skin), 0.25));
      }

      vec![Pass {
        textures: vec![skin],
        tints: Vec::new(),
        quads,
      }]
    }
  };

  for pass in &mut passes {
    transform_quads(&mut pass.quads, &special.transformation);
  }

  Ok(passes)
}

/// The base color and each pattern as passes of their own, or they'd lose depth ties and stripe.
fn patterns(
  stack: &PackStack,
  folder: &str,
  base: &str,
  item: &ItemStack,
  part: impl Fn(&mut Pass),
) -> Result<Vec<Pass>> {
  let layers = item
    .patterns
    .iter()
    .flatten()
    .map(|layer| (layer.pattern.as_str(), layer.color.as_str()));

  std::iter::once(("minecraft:base", base))
    .chain(layers)
    .map(|(pattern, color)| {
      let mut pass = Pass {
        textures: vec![texture(stack, &entity_texture(folder, pattern))?],
        tints: vec![dye_color(color)?],
        quads: Vec::new(),
      };

      part(&mut pass);

      for quad in &mut pass.quads {
        quad.tint = Some(0);
      }

      Ok(pass)
    })
    .collect()
}

fn skin(skins: &Skins, url: &str) -> Result<RgbaImage> {
  let png = skins
    .get(url)
    .ok_or_else(|| Error::MissingSkin(url.to_string()))?;
  let mut skin = read_png(png)?;

  // The game drops an old 64 × 32 skin's hat when none of it is see-through
  if skin.height() == 32 {
    let hat = || (0..32).flat_map(|y| (32..64).map(move |x| (x, y)));
    let opaque = hat().all(|(x, y)| {
      skin
        .get_pixel_checked(x, y)
        .is_none_or(|pixel| pixel[3] >= 128)
    });

    if opaque {
      for (x, y) in hat() {
        if let Some(pixel) = skin.get_pixel_mut_checked(x, y) {
          pixel[3] = 0;
        }
      }
    }
  }

  // The game draws the head's base layer opaque
  for (x, y) in (0..16).flat_map(|y| (0..32).map(move |x| (x, y))) {
    if let Some(pixel) = skin.get_pixel_mut_checked(x, y) {
      pixel[3] = u8::MAX;
    }
  }

  Ok(canvas_rounded(skin))
}
