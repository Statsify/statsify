mod font;
mod glyph;
mod outline;
mod packs;
mod subsets;
mod textures;

use std::fs;
use std::path::PathBuf;
use std::thread;

use clap::Parser;

use crate::font::GlyphSet;
use crate::outline::Style;
use crate::packs::Packs;
use crate::subsets::Subset;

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
  #[arg(long, help = "Characters to include")]
  subset: Subset,
  #[arg(long, default_value = "Minecraft", help = "Font family name")]
  family: String,
  #[arg(long, help = "Folder for the WOFF2 files")]
  out: PathBuf,
}

fn main() -> Result<()> {
  let options = Options::parse();
  let packs = Packs(&options.packs);
  let glyphs = textures::load(&packs, options.subset)?;
  let set = GlyphSet::new(&glyphs);
  fs::create_dir_all(&options.out)?;

  let write_font = |style| -> Result<()> {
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
  };

  thread::scope(|scope| {
    let fonts = Style::ALL.map(|style| scope.spawn(move || write_font(style)));
    fonts.into_iter().try_for_each(|font| font.join().unwrap())
  })
}
