//! Minecraft text: § codes and JSON text components, drawn with the default font's glyphs.

use std::collections::{BTreeMap, HashMap};

use image::{Rgba, RgbaImage};
use serde_json::Value;
use statsify_minecraft_font::{
  modern, Glyph, CELL_TOP, SHEAR_ORIGIN, SHEAR_RUN_PER_RISE, UNITS_PER_PIXEL,
};

use crate::canvas::{draw_image, draw_images, fill_rect, rgb, Rect};
use crate::{Error, PackStack, Result};

/// The chat colors by name, in § code order.
const COLORS: [(&str, u32); 16] = [
  ("black", 0x00_00_00),
  ("dark_blue", 0x00_00_aa),
  ("dark_green", 0x00_aa_00),
  ("dark_aqua", 0x00_aa_aa),
  ("dark_red", 0xaa_00_00),
  ("dark_purple", 0xaa_00_aa),
  ("gold", 0xff_aa_00),
  ("gray", 0xaa_aa_aa),
  ("dark_gray", 0x55_55_55),
  ("blue", 0x55_55_ff),
  ("green", 0x55_ff_55),
  ("aqua", 0x55_ff_ff),
  ("red", 0xff_55_55),
  ("light_purple", 0xff_55_ff),
  ("yellow", 0xff_ff_55),
  ("white", 0xff_ff_ff),
];

/// The name of a `§` color code's color, such as `aqua` for `§b`.
pub(crate) fn color_name(code: &str) -> Option<&'static str> {
  let index = code.strip_prefix('§')?.chars().next()?.to_digit(16)?;
  COLORS.get(index as usize).map(|&(name, _)| name)
}

pub(crate) const WHITE: u32 = 0xff_ff_ff;
const GOLD: u32 = 0xff_aa_00;

// Obfuscated text picks its glyphs with the Park-Miller generator, seeded by the tick
const SEED_STEP: u64 = 7919;
const MULTIPLIER: u64 = 16_807;
const MODULUS: u64 = 2_147_483_647;

const STRIKETHROUGH_TOP: f64 = 3.0;
const UNDERLINE_TOP: f64 = 8.0;

// 1.8 brightens gold's red after working out its shadow
fn shadow_color(color: u32) -> u32 {
  if color == GOLD {
    0x2a_2a_00
  } else {
    (color & 0xfc_fc_fc) >> 2
  }
}

#[derive(Clone, Copy, Default)]
struct Style {
  color: u32,
  bold: bool,
  italic: bool,
  underlined: bool,
  strikethrough: bool,
  obfuscated: bool,
}

impl Style {
  fn plain(color: u32) -> Self {
    Self {
      color,
      ..Self::default()
    }
  }
}

pub(crate) struct Run {
  text: String,
  style: Style,
}

/// Text in a color, split into runs of one style each.
pub(crate) fn runs(component: &Value, color: u32) -> Vec<Run> {
  let mut runs = Vec::new();
  parse_component(component, Style::plain(color), &mut runs);
  runs
}

// A color code clears bold, italic and the rest, as it does in game
fn parse_legacy(text: &str, base: Style, runs: &mut Vec<Run>) {
  let mut style = base;
  let mut current = String::new();
  let mut chars = text.chars();

  while let Some(char) = chars.next() {
    if char != '§' {
      current.push(char);
      continue;
    }

    if !current.is_empty() {
      runs.push(Run {
        text: std::mem::take(&mut current),
        style,
      });
    }

    match chars.next().map(|code| code.to_ascii_lowercase()) {
      Some(code @ ('0'..='9' | 'a'..='f')) => {
        let index = code.to_digit(16).unwrap_or_default() as usize;
        style = Style::plain(COLORS[index].1);
      }
      Some('r') => style = Style::plain(base.color),
      Some('k') => style.obfuscated = true,
      Some('l') => style.bold = true,
      Some('m') => style.strikethrough = true,
      Some('n') => style.underlined = true,
      Some('o') => style.italic = true,
      _ => {}
    }
  }

  if !current.is_empty() {
    runs.push(Run {
      text: current,
      style,
    });
  }
}

fn component_color(color: &str, fallback: u32) -> u32 {
  match color.strip_prefix('#') {
    Some(hex) => u32::from_str_radix(hex, 16).unwrap_or(fallback),
    None => COLORS
      .iter()
      .find(|(name, _)| *name == color)
      .map_or(fallback, |&(_, value)| value),
  }
}

fn parse_component(component: &Value, inherited: Style, runs: &mut Vec<Run>) {
  match component {
    Value::String(text) => parse_legacy(text, inherited, runs),
    Value::Array(children) => {
      for child in children {
        parse_component(child, inherited, runs);
      }
    }
    Value::Object(component) => {
      let flag = |key: &str, inherited: bool| {
        component
          .get(key)
          .and_then(Value::as_bool)
          .unwrap_or(inherited)
      };

      let style = Style {
        color: component
          .get("color")
          .and_then(Value::as_str)
          .map_or(inherited.color, |color| {
            component_color(color, inherited.color)
          }),
        bold: flag("bold", inherited.bold),
        italic: flag("italic", inherited.italic),
        underlined: flag("underlined", inherited.underlined),
        strikethrough: flag("strikethrough", inherited.strikethrough),
        obfuscated: flag("obfuscated", inherited.obfuscated),
      };

      let text = component.get("text").and_then(Value::as_str);
      parse_legacy(text.unwrap_or_default(), style, runs);

      let extra = component.get("extra").and_then(Value::as_array);

      for child in extra.into_iter().flatten() {
        parse_component(child, style, runs);
      }
    }
    _ => {}
  }
}

pub(crate) struct DrawOptions {
  pub scale: u32,
  pub shadow: bool,
  pub tick: u32,
}

fn pixels(units: f64, scale: f64) -> f64 {
  units * scale / f64::from(UNITS_PER_PIXEL)
}

fn advance(glyph: Option<&Glyph>, bold: bool) -> i32 {
  glyph.map_or(0, |glyph| {
    glyph.advance + if bold { glyph.bold_offset } else { 0 }
  })
}

/// The pack's default font. A character no provider has takes no space and draws nothing.
pub(crate) struct Font {
  glyphs: BTreeMap<char, Glyph>,
  /// The characters obfuscated text swaps in, by advance and texel size.
  same_width: HashMap<(i32, i32), Vec<char>>,
}

impl Font {
  /// Loads `minecraft:default`, with every pack's providers in priority order as the game does.
  pub fn load(stack: &PackStack) -> Result<Self> {
    let font = modern::load(stack, "minecraft:default", &|_| true)
      .map_err(|error| Error::Font(error.to_string()))?;

    let mut same_width: HashMap<_, Vec<_>> = HashMap::new();

    for (&char, glyph) in &font.glyphs {
      if glyph.bitmap.width() > 0 {
        let key = (glyph.advance, glyph.units_per_texel);
        same_width.entry(key).or_default().push(char);
      }
    }

    Ok(Self {
      glyphs: font.glyphs,
      same_width,
    })
  }

  /// The width in text pixels.
  pub fn width(&self, runs: &[Run]) -> f64 {
    let units: i32 = runs
      .iter()
      .flat_map(|run| {
        let bold = run.style.bold;
        run
          .text
          .chars()
          .map(move |char| advance(self.glyphs.get(&char), bold))
      })
      .sum();

    f64::from(units) / f64::from(UNITS_PER_PIXEL)
  }

  /// Draws text with its top left corner at `x`, `y` in text pixels.
  pub fn draw(
    &self,
    canvas: &mut RgbaImage,
    runs: &[Run],
    (x, y): (f64, f64),
    options: &DrawOptions,
  ) {
    if options.shadow {
      self.line(canvas, runs, (x, y), options, true);
    }

    self.line(canvas, runs, (x, y), options, false);
  }

  fn line(
    &self,
    canvas: &mut RgbaImage,
    runs: &[Run],
    (x, y): (f64, f64),
    options: &DrawOptions,
    shadow: bool,
  ) {
    let scale = f64::from(options.scale);
    let top = y * scale;
    let mut cursor = x * scale;
    let mut seed = u64::from(options.tick) * SEED_STEP + 1;

    for Run { text, style } in runs {
      let color = rgb(if shadow {
        shadow_color(style.color)
      } else {
        style.color
      });

      for mut char in text.chars() {
        if style.obfuscated && char != ' ' {
          seed = seed * MULTIPLIER % MODULUS;

          let same = self
            .glyphs
            .get(&char)
            .and_then(|glyph| self.same_width.get(&(glyph.advance, glyph.units_per_texel)));

          if let Some(same) = same {
            char = same[(seed % same.len() as u64) as usize];
          }
        }

        let glyph = self.glyphs.get(&char);

        if let Some(glyph) = glyph {
          let offset = pixels(f64::from(glyph.bold_offset), scale);
          let shift = if shadow { offset } else { 0.0 };
          let at = (cursor + shift, top + shift);
          draw_glyph(canvas, glyph, at, color, style.italic, scale);

          if style.bold {
            let at = (at.0 + offset, at.1);
            draw_glyph(canvas, glyph, at, color, style.italic, scale);
          }
        }

        // Lines move a whole pixel for the shadow, whatever the glyph
        let width = pixels(f64::from(advance(glyph, style.bold)), scale);
        let line = if shadow { scale } else { 0.0 };

        if style.strikethrough {
          let rect = Rect::new(
            cursor + line,
            top + STRIKETHROUGH_TOP * scale + line,
            width,
            scale,
          );
          fill_rect(canvas, rect, color);
        }

        if style.underlined {
          let rect = Rect::new(
            cursor - scale + line,
            top + UNDERLINE_TOP * scale + line,
            width + scale,
            scale,
          );
          fill_rect(canvas, rect, color);
        }

        cursor += width;
      }
    }
  }
}

fn draw_glyph(
  canvas: &mut RgbaImage,
  glyph: &Glyph,
  (x, y): (f64, f64),
  color: Rgba<u8>,
  italic: bool,
  scale: f64,
) {
  let bitmap = &glyph.bitmap;

  if bitmap.width() == 0 {
    return;
  }

  let texel = |column: u32, row: u32| {
    if bitmap.get(column as isize, row as isize) {
      color
    } else {
      Rgba([0; 4])
    }
  };

  let (width, height) = (bitmap.width() as f64, bitmap.height() as f64);
  let size = pixels(f64::from(glyph.units_per_texel), scale);
  let top = y + pixels(f64::from(CELL_TOP - glyph.top), scale);

  if !italic {
    let source = Rect::new(0.0, 0.0, width, height);
    let target = Rect::new(x, top, width * size, height * size);
    draw_image(canvas, source, target, texel);
    return;
  }

  // Italics lean each row by how far its middle sits above the shear's origin
  let rows: Vec<_> = (0..bitmap.height())
    .map(|row| {
      let row = row as f64;
      let middle = f64::from(glyph.top) - (row + 0.5) * f64::from(glyph.units_per_texel);
      let lean = (middle - f64::from(SHEAR_ORIGIN)) / f64::from(SHEAR_RUN_PER_RISE);
      let left = (x + pixels(lean, scale)).round();

      let source = Rect::new(0.0, row, width, 1.0);
      (
        source,
        Rect::new(left, top + row * size, width * size, size),
      )
    })
    .collect();

  draw_images(canvas, &rows, texel);
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn splits_section_codes_and_components_into_styled_runs() {
    let component = json!([
      "§6Gold §lbold§r plain",
      { "text": "§oleans", "color": "#123456", "extra": ["§nkept", { "text": "!", "bold": true }] },
    ]);

    let styled: Vec<_> = runs(&component, WHITE)
      .into_iter()
      .map(|Run { text, style }| {
        let Style {
          color,
          bold,
          italic,
          underlined,
          ..
        } = style;
        (text, color, bold, italic, underlined)
      })
      .collect();

    let run = |text: &str, color, bold, italic, underlined| {
      (text.to_string(), color, bold, italic, underlined)
    };

    assert_eq!(
      styled,
      [
        run("Gold ", GOLD, false, false, false),
        run("bold", GOLD, true, false, false),
        run(" plain", WHITE, false, false, false),
        run("leans", 0x12_34_56, false, true, false),
        run("kept", 0x12_34_56, false, false, true),
        run("!", 0x12_34_56, true, false, false),
      ]
    );

    assert_eq!(shadow_color(0xff_ff_55), 0x3f_3f_15);
    assert_eq!(shadow_color(GOLD), 0x2a_2a_00);
  }
}
