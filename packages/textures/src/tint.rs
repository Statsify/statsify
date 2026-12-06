use image::RgbaImage;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{namespaced, Error, ItemStack, PotionEffect, Result};

/// 26.3's colors for the effects 1.8 items can carry.
const EFFECT_COLORS: [(&str, u32); 23] = [
  ("minecraft:speed", 0x33ebff),
  ("minecraft:slowness", 0x8bafe0),
  ("minecraft:haste", 0xd9c043),
  ("minecraft:mining_fatigue", 0x4a4217),
  ("minecraft:strength", 0xffc700),
  ("minecraft:instant_health", 0xf82423),
  ("minecraft:instant_damage", 0xa9656a),
  ("minecraft:jump_boost", 0xfdff84),
  ("minecraft:nausea", 0x551d4a),
  ("minecraft:regeneration", 0xcd5cab),
  ("minecraft:resistance", 0x9146f0),
  ("minecraft:fire_resistance", 0xff9900),
  ("minecraft:water_breathing", 0x98dac0),
  ("minecraft:invisibility", 0xf6f6f6),
  ("minecraft:blindness", 0x1f1f23),
  ("minecraft:night_vision", 0xc2ff66),
  ("minecraft:hunger", 0x587653),
  ("minecraft:weakness", 0x484d48),
  ("minecraft:poison", 0x87a363),
  ("minecraft:wither", 0x736156),
  ("minecraft:health_boost", 0xf87d23),
  ("minecraft:absorption", 0x2552a5),
  ("minecraft:saturation", 0xf82423),
];

/// Dye colors in the order of 1.8 wool's Damage values.
const DYES: [(&str, u32); 16] = [
  ("white", 0xf9fffe),
  ("orange", 0xf9801d),
  ("magenta", 0xc74ebd),
  ("light_blue", 0x3ab3da),
  ("yellow", 0xfed83d),
  ("lime", 0x80c71f),
  ("pink", 0xf38baa),
  ("gray", 0x474f52),
  ("light_gray", 0x9d9d97),
  ("cyan", 0x169c9c),
  ("purple", 0x8932b8),
  ("blue", 0x3c44aa),
  ("brown", 0x835432),
  ("green", 0x5e7c16),
  ("red", 0xb02e26),
  ("black", 0x1d1d21),
];

pub(crate) fn dye_color(dye: &str) -> Result<u32> {
  DYES
    .iter()
    .find(|(name, _)| *name == dye)
    .map(|(_, color)| *color)
    .ok_or_else(|| Error::UnknownColor(format!("the dye {dye}")))
}

/// Where a layer of an item model takes its color from.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum TintSource {
  Constant(u32),
  Dye(u32),
  Potion(u32),
  /// A component Hypixel's items never have, so always the default.
  Default(u32),
  Grass {
    temperature: f64,
    downfall: f64,
  },
}

impl TintSource {
  pub(crate) fn parse(tint: &Value) -> std::result::Result<Self, String> {
    let kind = tint.get("type").and_then(Value::as_str).map(namespaced);
    let color = |key: &str| {
      tint
        .get(key)
        .and_then(rgb)
        .ok_or_else(|| format!("a tint's {key} isn't a color"))
    };

    Ok(match kind.as_deref() {
      Some("minecraft:constant") => Self::Constant(color("value")?),
      Some("minecraft:dye") => Self::Dye(color("default")?),
      Some("minecraft:potion") => Self::Potion(color("default")?),
      Some(
        "minecraft:firework"
        | "minecraft:map_color"
        | "minecraft:team"
        | "minecraft:custom_model_data",
      ) => Self::Default(color("default")?),
      Some("minecraft:grass") => {
        let number = |key: &str| {
          tint
            .get(key)
            .and_then(Value::as_f64)
            .ok_or_else(|| format!("a grass tint's {key} isn't a number"))
        };

        Self::Grass {
          temperature: number("temperature")?,
          downfall: number("downfall")?,
        }
      }
      _ => return Err(format!("unknown tint {tint}")),
    })
  }

  pub(crate) fn is_grass(&self) -> bool {
    matches!(self, Self::Grass { .. })
  }

  pub(crate) fn color(&self, item: &ItemStack, grass: Option<&RgbaImage>) -> Result<u32> {
    Ok(match *self {
      Self::Constant(color) | Self::Default(color) => color,
      Self::Dye(default) => item.color.unwrap_or(default),
      Self::Potion(default) => match item.effects.as_deref() {
        Some(effects) if !effects.is_empty() => potion_color(effects)?,
        _ => default,
      },
      Self::Grass {
        temperature,
        downfall,
      } => {
        let grass = grass.ok_or_else(|| Error::MissingTexture("colormap/grass".to_string()))?;
        grass_color(grass, temperature, downfall)?
      }
    })
  }
}

// JavaScript's Math.round
fn round(value: f64) -> f64 {
  (value + 0.5).floor()
}

/// A tint color: a number, whose bits past RGB are dropped, or red, green and blue from 0 to 1.
fn rgb(color: &Value) -> Option<u32> {
  match color {
    Value::Array(channels) => {
      let [red, green, blue] = [0, 1, 2].map(|channel| {
        let value = channels.get(channel).and_then(Value::as_f64)?;
        Some(round(value * 255.0) as i64 as u32)
      });

      Some(red? << 16 | green? << 8 | blue?)
    }
    color => Some(color.as_f64()? as i64 as u32 & 0xffffff),
  }
}

/// Effects mix weighted by level, as potion colors do in game.
fn potion_color(effects: &[PotionEffect]) -> Result<u32> {
  let mut sums = [0.0; 3];
  let mut total = 0.0;

  for effect in effects {
    let (_, color) = EFFECT_COLORS
      .iter()
      .find(|(id, _)| *id == effect.id)
      .ok_or_else(|| Error::UnknownColor(effect.id.clone()))?;

    let weight = f64::from(effect.amplifier.unwrap_or(0)) + 1.0;

    for (channel, sum) in sums.iter_mut().enumerate() {
      *sum += f64::from(color >> (16 - 8 * channel) & 0xff) * weight;
    }

    total += weight;
  }

  let [red, green, blue] = sums.map(|sum| round(sum / total) as u32);
  Ok(red << 16 | green << 8 | blue)
}

fn grass_color(colormap: &RgbaImage, temperature: f64, downfall: f64) -> Result<u32> {
  let x = ((1.0 - temperature) * 255.0).floor();
  let y = ((1.0 - downfall * temperature) * 255.0).floor();

  colormap
    .get_pixel_checked(x as u32, y as u32)
    .filter(|_| x >= 0.0 && y >= 0.0)
    .map(|pixel| u32::from_be_bytes([0, pixel[0], pixel[1], pixel[2]]))
    .ok_or_else(|| {
      Error::UnknownColor(format!(
        "grass at temperature {temperature} and downfall {downfall}"
      ))
    })
}
