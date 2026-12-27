mod font;
mod glyph;
mod outline;
mod packs;
mod subsets;
mod textures;

use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use clap::Parser;
use rayon::prelude::*;

use crate::font::GlyphSet;
use crate::outline::Style;
use crate::packs::Packs;
use crate::subsets::{Selection, Subset};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

#[derive(Parser)]
#[command(about = "Converts Minecraft 1.8 font textures into WOFF2 fonts")]
struct Options {
  #[arg(
    long = "pack",
    required = true,
    help = "Resource pack folder; later packs override earlier ones"
  )]
  packs: Vec<PathBuf>,
  #[arg(
    long,
    help = "ascii.png layout, the bot's packages/rendering/positions.json"
  )]
  positions: PathBuf,
  #[arg(
    long,
    value_delimiter = ',',
    default_value = "latin",
    help = "Subsets to include besides Hypixel symbols"
  )]
  subsets: Vec<Subset>,
  #[arg(long, default_value = "Minecraft", help = "Font family name")]
  family: String,
  #[arg(long, help = "Folder for the WOFF2 files")]
  out: PathBuf,
}

fn main() -> Result<()> {
  let start = Instant::now();

  let options = Options::parse();
  let packs = Packs(&options.packs);
  let selection = Selection::new(&options.subsets);

  let glyphs = textures::load(&packs, &fs::read(options.positions)?, |character| {
    selection.contains(character)
  })?;

  let set = GlyphSet::new(&glyphs)?;
  fs::create_dir_all(&options.out)?;

  Style::ALL.par_iter().try_for_each(|&style| -> Result<()> {
    let font = font::build(&options.family, style, &set)?;

    let file_name = match style {
      Style::Regular => format!("{}.woff2", options.family),
      _ => format!("{} {}.woff2", options.family, style.name()),
    };

    fs::write(options.out.join(&file_name), &font)?;
    println!(
      "{file_name}: {} characters, {} glyphs, {} bytes",
      glyphs.len(),
      set.len(),
      font.len()
    );

    Ok(())
  })?;

  println!("Done in {:.2?}", start.elapsed());

  Ok(())
}
