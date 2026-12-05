mod font;
mod glyph;
mod legacy;
mod modern;
mod packs;
mod subsets;

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use clap::{Args, Parser, Subcommand};
use rayon::prelude::*;

use crate::font::GlyphSet;
use crate::glyph::{Glyph, Style};
use crate::packs::Packs;
use crate::subsets::Selection;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

pub struct SourceFont {
  glyphs: BTreeMap<char, Glyph>,
  strikeout_top: i32,
}

#[derive(Parser)]
#[command(about = "Converts Minecraft font textures into WOFF2 fonts")]
struct Cli {
  #[command(subcommand)]
  source: Source,
}

#[derive(Subcommand)]
enum Source {
  #[command(about = "1.8 fonts: ascii.png, unicode_page_XX.png and glyph_sizes.bin")]
  Legacy {
    #[command(flatten)]
    options: Options,
    #[arg(
      long,
      help = "ascii.png layout, the bot's packages/rendering/positions.json"
    )]
    positions: PathBuf,
  },
  #[command(about = "Fonts defined by assets/<namespace>/font/*.json, like 26.3 and 26.4")]
  Modern {
    #[command(flatten)]
    options: Options,
    #[arg(long, default_value = "minecraft:default", help = "Font to convert")]
    font: String,
  },
}

#[derive(Args)]
struct Options {
  #[arg(
    long = "pack",
    required = true,
    help = "Resource pack folder; later packs override earlier ones"
  )]
  packs: Vec<PathBuf>,
  #[arg(
    long,
    value_delimiter = ',',
    default_value = "latin",
    help = "Subsets to include besides Hypixel symbols: all, latin, latin-ext, greek, cyrillic, hebrew, \
            arabic, devanagari, thai, chinese, japanese, korean, symbols"
  )]
  subsets: Vec<String>,
  #[arg(long, default_value = "Minecraft", help = "Font family name")]
  family: String,
  #[arg(long, help = "Folder for the WOFF2 files")]
  out: PathBuf,
}

fn main() -> Result<()> {
  let start = Instant::now();

  let (options, source) = match Cli::parse().source {
    Source::Legacy { options, positions } => {
      let selection = Selection::new(&options.subsets)?;
      let source = legacy::load(&Packs::new(options.packs.clone()), &positions, &selection)?;
      (options, source)
    }
    Source::Modern { options, font } => {
      let selection = Selection::new(&options.subsets)?;
      let source = modern::load(&Packs::new(options.packs.clone()), &font, &selection)?;
      (options, source)
    }
  };

  let set = GlyphSet::new(&source.glyphs)?;
  fs::create_dir_all(&options.out)?;

  Style::ALL.par_iter().try_for_each(|&style| -> Result<()> {
    let font = font::build(&options.family, style, &set, source.strikeout_top)?;

    let file_name = match style {
      Style::Regular => format!("{}.woff2", options.family),
      _ => format!("{} {}.woff2", options.family, style.name()),
    };

    fs::write(options.out.join(&file_name), &font)?;
    println!(
      "{file_name}: {} characters, {} glyphs, {} bytes",
      source.glyphs.len(),
      set.len(),
      font.len()
    );

    Ok(())
  })?;

  println!("Done in {:.2?}", start.elapsed());

  Ok(())
}
