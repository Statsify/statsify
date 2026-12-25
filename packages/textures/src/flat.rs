use image::{Rgba, RgbaImage};
use serde::Deserialize;

use crate::canvas::{canvas_rounded, decode_png, draw_image, draw_over, tinted, Rect};
use crate::renderer::SIZE;
use crate::tint::grass_color;
use crate::{Error, Result, Skins};

const STEVE: &str = "entity/steve";

const INVENTORY_TEMPERATURE: f64 = 0.5;
const INVENTORY_DOWNFALL: f64 = 1.0;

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

/// Draws 1.8's icon flat, `16 * scale` pixels square. `textures` reads a 1.8 texture by its path
/// under `textures/`.
pub fn render_flat_icon(
  icon: &FlatIcon,
  scale: u32,
  textures: impl Fn(&str) -> Result<RgbaImage>,
  skins: &Skins,
) -> Result<RgbaImage> {
  let mut base = RgbaImage::new(SIZE, SIZE);
  let whole = Rect::new(0.0, 0.0, SIZE, SIZE);

  match icon {
    FlatIcon::Layers { layers } => {
      for FlatLayer { path, tint } in layers {
        let mut image = textures(path)?;

        if let Some(tint) = *tint {
          let color = match tint {
            FlatTint::Color(color) => color,
            FlatTint::Colormap(colormap) => {
              let name = match colormap {
                Colormap::Grass => "colormap/grass",
                Colormap::Foliage => "colormap/foliage",
              };
              grass_color(&textures(name)?, INVENTORY_TEMPERATURE, INVENTORY_DOWNFALL)?
            }
          };

          image = canvas_rounded(tinted(&image, color));
        }

        // An animated texture's first frame is the square at its top
        let side = image.width();
        draw_part(&mut base, &image, Rect::new(0.0, 0.0, side, side), whole);
      }
    }

    FlatIcon::Chest { path } => {
      let chest = textures(path)?;
      // The front is the chest's base, lid and latch
      let parts = [
        (Rect::new(14.0, 33.0, 14, 10), Rect::new(1.0, 5.0, 14, 10)),
        (Rect::new(14.0, 14.0, 14, 5), Rect::new(1.0, 1.0, 14, 5)),
        (Rect::new(1.0, 1.0, 2, 4), Rect::new(7.0, 4.0, 2, 4)),
      ];

      for (source, target) in parts {
        draw_part(&mut base, &chest, source, target);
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
