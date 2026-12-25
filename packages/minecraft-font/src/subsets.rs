use std::collections::HashSet;
use std::ops::RangeInclusive;

use clap::ValueEnum;

const HYPIXEL_SYMBOLS: &str = "ğİŞşŴŵžƒȇʔʕʖ͜ΓΘΣΦΩαβδμπστ҉ௐಠ༼༽ლዞⁿ∅∈∙√∞∩≈≡≤≥⋆⌠⌡⍟─━│┌┐└┘┛├┤┬┳┴┻┼═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟╠╡\
                               ╢╣╤╥╦╧╨╩╪╫╬╯▀▄█▌▐░▒▓■□▶●◕◡☁☂☃★☆☘☠☢☣☬☯☹☼♆♔♕♗♝♞♥♦♪♫⚑⚔⚜⚝⚠⚡⚰✆✈✌✏✙✠✥✦✪✫✭\
                               ✯✰✳✴✵✶✷✺✼✿❀❁❂❈❋❚❣❤❦❶➜⥈⦾⧈⧉つツヘ彡";

// Statsify's 1.8 packs draw custom Hypixel icons over these codepoints.
const STATSIFY_ICONS: RangeInclusive<u32> = 0x1A00..=0x1A5F;

#[derive(Clone, Copy, ValueEnum)]
pub enum Subset {
  All,
  Latin,
}

impl Subset {
  #[allow(
    clippy::single_range_in_vec_init,
    reason = "a subset is a list of ranges, and some have only one"
  )]
  fn ranges(self) -> &'static [RangeInclusive<u32>] {
    match self {
      Subset::All => &[0..=char::MAX as u32],
      Subset::Latin => &[
        0x20..=0x7E,
        0xA0..=0xFF,
        0x131..=0x131,
        0x152..=0x153,
        0x2BB..=0x2BC,
        0x2C6..=0x2C6,
        0x2DA..=0x2DA,
        0x2DC..=0x2DC,
        0x2000..=0x206F,
        0x20AC..=0x20AC,
        0x2122..=0x2122,
        0x2191..=0x2191,
        0x2193..=0x2193,
        0x2212..=0x2212,
        0x2215..=0x2215,
        0xFEFF..=0xFEFF,
        0xFFFD..=0xFFFD,
      ],
    }
  }
}

pub struct Selection {
  ranges: Vec<RangeInclusive<u32>>,
  symbols: HashSet<char>,
}

impl Selection {
  pub fn new(subsets: &[Subset]) -> Self {
    let mut ranges = vec![STATSIFY_ICONS];
    ranges.extend(subsets.iter().flat_map(|subset| subset.ranges()).cloned());

    Self {
      ranges,
      symbols: HYPIXEL_SYMBOLS.chars().collect(),
    }
  }

  pub fn contains(&self, character: char) -> bool {
    let codepoint = u32::from(character);
    is_text(character)
      && (self.symbols.contains(&character)
        || self.ranges.iter().any(|range| range.contains(&codepoint)))
  }
}

// Browsers reject a font whose cmap maps U+FFFF, and no text has noncharacters or controls.
fn is_text(character: char) -> bool {
  let codepoint = u32::from(character);
  let is_noncharacter = codepoint & 0xFFFE == 0xFFFE || (0xFDD0..=0xFDEF).contains(&codepoint);
  !is_noncharacter && !character.is_control()
}
