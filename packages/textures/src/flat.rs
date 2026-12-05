//! 1.8's item icons drawn flat from its textures, by their paths: an item's layers, a chest's
//! front, a banner's flag or a head's face.

use image::{Rgba, RgbaImage};
use serde::Deserialize;

use crate::canvas::{decode_png, draw_image, draw_over, premultiply, tinted, Rect};
use crate::glint;
use crate::{Error, Result, Skins};

const SIZE: u32 = 16;

const GLINT: &str = "misc/enchanted_item_glint";
const STEVE: &str = "entity/steve";

// 1.8 colors inventory grass and leaves as a biome at temperature 0.5 and rainfall 1.0
const COLORMAP_TEXEL: (u32, u32) = (127, 127);

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Colormap {
  Grass,
  Foliage,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(untagged)]
pub enum FlatTint {
  Color(u32),
  Colormap(Colormap),
}

#[derive(Clone, Debug, Deserialize)]
pub struct FlatLayer {
  pub path: String,
  pub tint: Option<FlatTint>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum FlatIcon {
  Layers {
    layers: Vec<FlatLayer>,
  },
  Chest {
    path: String,
  },
  /// Drawn without its base color or patterns.
  Banner {
    path: String,
  },
  Face {
    path: String,
  },
  Head {
    skin: Option<String>,
  },
}

fn draw_part(canvas: &mut RgbaImage, image: &RgbaImage, source: Rect, target: Rect) {
  draw_image(canvas, source, target, |x, y| {
    image
      .get_pixel_checked(x, y)
      .copied()
      .unwrap_or(Rgba([0; 4]))
  });
}

fn draw_face(canvas: &mut RgbaImage, skin: &RgbaImage, hat: bool) {
  let face = Rect::new(0.0, 0.0, SIZE, SIZE);
  draw_part(canvas, skin, Rect::new(8.0, 8.0, 8, 8), face);

  if hat {
    draw_part(canvas, skin, Rect::new(40.0, 8.0, 8, 8), face);
  }
}

// 1.8 drops the hat when the skin's top-right corner has no see-through pixel
fn has_hat(skin: &RgbaImage) -> bool {
  (32..64).any(|x| {
    (0..32).any(|y| {
      skin
        .get_pixel_checked(x, y)
        .is_none_or(|pixel| pixel[3] < 128)
    })
  })
}

/// Draws an icon `16 * scale` pixels square. Enchanted layers get 1.8's glint, which 1.8 never
/// draws on heads, chests or banners. `textures` reads a 1.8 texture by its path under `textures/`.
pub fn render_flat_icon(
  icon: &FlatIcon,
  scale: u32,
  enchanted: bool,
  textures: impl Fn(&str) -> Result<RgbaImage>,
  skins: &Skins,
) -> Result<RgbaImage> {
  let mut base = RgbaImage::new(SIZE, SIZE);
  let whole = Rect::new(0.0, 0.0, SIZE, SIZE);

  match icon {
    FlatIcon::Layers { layers } => {
      for FlatLayer { path, tint } in layers {
        let mut image = textures(path)?;

        let color = match tint {
          None => None,
          Some(FlatTint::Color(color)) => Some(*color),
          Some(FlatTint::Colormap(colormap)) => {
            let name = match colormap {
              Colormap::Grass => "colormap/grass",
              Colormap::Foliage => "colormap/foliage",
            };
            let colormap = textures(name)?;
            let [red, green, blue, _] = colormap
              .get_pixel_checked(COLORMAP_TEXEL.0, COLORMAP_TEXEL.1)
              .ok_or_else(|| Error::InvalidPng(name.to_string()))?
              .0;
            Some(u32::from_be_bytes([0, red, green, blue]))
          }
        };

        if let Some(color) = color {
          image = tinted(&image, color);
          premultiply(&mut image);
        }

        // An animated texture stacks its frames, so the first is the square at the top
        let side = image.width();
        draw_part(&mut base, &image, Rect::new(0.0, 0.0, side, side), whole);
      }
    }

    FlatIcon::Chest { path } => {
      let chest = textures(path)?;
      // The front is the chest's base, lid and latch
      let parts = [
        ((14.0, 33.0, 14, 10), (1.0, 5.0, 14, 10)),
        ((14.0, 14.0, 14, 5), (1.0, 1.0, 14, 5)),
        ((1.0, 1.0, 2, 4), (7.0, 4.0, 2, 4)),
      ];

      for ((x, y, width, height), (to_x, to_y, to_width, to_height)) in parts {
        let source = Rect::new(x, y, width, height);
        draw_part(
          &mut base,
          &chest,
          source,
          Rect::new(to_x, to_y, to_width, to_height),
        );
      }
    }

    FlatIcon::Banner { path } => {
      let flag = Rect::new(1.0, 1.0, 20, 40);
      draw_part(
        &mut base,
        &textures(path)?,
        flag,
        Rect::new(4.0, 0.0, 8, 16),
      );
    }

    FlatIcon::Face { path } => draw_face(&mut base, &textures(path)?, true),

    FlatIcon::Head { skin } => {
      let skin = match skin {
        Some(url) => decode_png(
          skins
            .get(url)
            .ok_or_else(|| Error::MissingSkin(url.clone()))?,
        )?,
        None => textures(STEVE)?,
      };

      draw_face(&mut base, &skin, has_hat(&skin));
    }
  }

  let mut canvas = RgbaImage::new(SIZE * scale, SIZE * scale);
  draw_over(&mut canvas, &base);

  if enchanted && matches!(icon, FlatIcon::Layers { .. }) {
    glint::draw(&mut canvas, &textures(GLINT)?, true, 0.0);
  }

  Ok(canvas)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn keeps_the_hat_only_when_part_of_the_corner_is_see_through() {
    let mut skin = RgbaImage::from_pixel(64, 64, Rgba([255; 4]));
    assert!(!has_hat(&skin));

    skin.put_pixel(63, 31, Rgba([0; 4]));
    assert!(has_hat(&skin));
    assert!(has_hat(&RgbaImage::new(32, 32)));
  }
}
