use std::ops::RangeInclusive;

use clap::ValueEnum;

const HYPIXEL_SYMBOLS: &str = "ğİŞşŴŵžƒȇʔʕʖ͜ΓΘΣΦΩαβδμπστ҉ௐಠ༼༽ლዞⁿ∅∈∙√∞∩≈≡≤≥⋆⌠⌡⍟─━│┌┐└┘┛├┤┬┳┴┻┼═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟╠╡\
                               ╢╣╤╥╦╧╨╩╪╫╬╯▀▄█▌▐░▒▓■□▶●◕◡☁☂☃★☆☘☠☢☣☬☯☹☼♆♔♕♗♝♞♥♦♪♫⚑⚔⚜⚝⚠⚡⚰✆✈✌✏✙✠✥✦✪✫✭\
                               ✯✰✳✴✵✶✷✺✼✿❀❁❂❈❋❚❣❤❦❶➜⥈⦾⧈⧉つツヘ彡";

// Statsify's 1.8 packs draw custom Hypixel icons over these codepoints.
const STATSIFY_ICONS: RangeInclusive<u32> = 0x1A00..=0x1A5F;

const LATIN: [RangeInclusive<u32>; 17] = [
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
];

#[derive(Clone, Copy, PartialEq, ValueEnum)]
pub enum Subset {
  All,
  #[value(help = "Only the characters in ascii.png")]
  Ascii,
  #[value(help = "Latin, Hypixel's symbols and Statsify's icons")]
  Latin,
}

impl Subset {
  pub fn contains(self, character: char) -> bool {
    is_text(character)
      && match self {
        Subset::All | Subset::Ascii => true,
        Subset::Latin => is_latin(character) || HYPIXEL_SYMBOLS.contains(character),
      }
  }
}

fn is_latin(character: char) -> bool {
  let codepoint = u32::from(character);
  STATSIFY_ICONS.contains(&codepoint) || LATIN.iter().any(|range| range.contains(&codepoint))
}

// Browsers reject a font whose cmap maps U+FFFF.
fn is_text(character: char) -> bool {
  let codepoint = u32::from(character);
  let is_noncharacter = codepoint & 0xFFFE == 0xFFFE || (0xFDD0..=0xFDEF).contains(&codepoint);
  !is_noncharacter && !character.is_control()
}
