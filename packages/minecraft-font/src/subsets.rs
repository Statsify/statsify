use std::collections::HashSet;
use std::ops::RangeInclusive;

use crate::Result;

const HYPIXEL_SYMBOLS: &str = "ğİŞşŴŵžƒȇʔʕʖ͜ΓΘΣΦΩαβδμπστ҉ௐಠ༼༽ლዞⁿ∅∈∙√∞∩≈≡≤≥⋆⌠⌡⍟─━│┌┐└┘┛├┤┬┳┴┻┼═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟╠╡\
                               ╢╣╤╥╦╧╨╩╪╫╬╯▀▄█▌▐░▒▓■□▶●◕◡☁☂☃★☆☘☠☢☣☬☯☹☼♆♔♕♗♝♞♥♦♪♫⚑⚔⚜⚝⚠⚡⚰✆✈✌✏✙✠✥✦✪✫✭\
                               ✯✰✳✴✵✶✷✺✼✿❀❁❂❈❋❚❣❤❦❶➜⥈⦾⧈⧉つツヘ彡";

// Statsify's 1.8 packs draw custom Hypixel icons over these codepoints.
const STATSIFY_ICONS: RangeInclusive<u32> = 0x1A00..=0x1A5F;

const CJK_PUNCTUATION: RangeInclusive<u32> = 0x3000..=0x303F;
const CJK_EXTENSION_A: RangeInclusive<u32> = 0x3400..=0x4DBF;
const CJK_IDEOGRAPHS: RangeInclusive<u32> = 0x4E00..=0x9FFF;
const CJK_COMPATIBILITY: RangeInclusive<u32> = 0xF900..=0xFAFF;
const FULLWIDTH_FORMS: RangeInclusive<u32> = 0xFF00..=0xFFEF;

const SUBSETS: [(&str, &[RangeInclusive<u32>]); 12] = [
  (
    "latin",
    &[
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
  ),
  (
    "latin-ext",
    &[
      0x100..=0x2AF,
      0x1D00..=0x1DBF,
      0x1E00..=0x1EFF,
      0x20A0..=0x20CF,
      0x2C60..=0x2C7F,
      0xA720..=0xA7FF,
    ],
  ),
  ("greek", &[0x370..=0x3FF, 0x1F00..=0x1FFF]),
  (
    "cyrillic",
    &[
      0x400..=0x52F,
      0x1C80..=0x1C8F,
      0x2DE0..=0x2DFF,
      0xA640..=0xA69F,
    ],
  ),
  ("hebrew", &[0x590..=0x5FF, 0xFB1D..=0xFB4F]),
  (
    "arabic",
    &[
      0x600..=0x6FF,
      0x750..=0x77F,
      0x8A0..=0x8FF,
      0xFB50..=0xFDFF,
      0xFE70..=0xFEFF,
    ],
  ),
  ("devanagari", &[0x900..=0x97F, 0xA8E0..=0xA8FF]),
  ("thai", &[0xE00..=0xE7F]),
  (
    "chinese",
    &[
      CJK_PUNCTUATION,
      CJK_EXTENSION_A,
      CJK_IDEOGRAPHS,
      CJK_COMPATIBILITY,
      FULLWIDTH_FORMS,
      0x2E80..=0x2FDF,
      0x3100..=0x312F,
      0x31A0..=0x31BF,
    ],
  ),
  (
    "japanese",
    &[
      CJK_PUNCTUATION,
      CJK_EXTENSION_A,
      CJK_IDEOGRAPHS,
      CJK_COMPATIBILITY,
      FULLWIDTH_FORMS,
      0x3040..=0x30FF,
      0x31F0..=0x31FF,
    ],
  ),
  (
    "korean",
    &[
      CJK_PUNCTUATION,
      FULLWIDTH_FORMS,
      0x1100..=0x11FF,
      0x3130..=0x318F,
      0xA960..=0xA97F,
      0xAC00..=0xD7FF,
    ],
  ),
  ("symbols", &[0x2100..=0x2BFF]),
];

pub struct Selection {
  all: bool,
  ranges: Vec<RangeInclusive<u32>>,
  symbols: HashSet<u32>,
}

impl Selection {
  pub fn new(names: &[String]) -> Result<Self> {
    let mut ranges = vec![STATSIFY_ICONS];
    let mut all = false;

    for name in names {
      if name == "all" {
        all = true;
        continue;
      }

      let (_, subset) = SUBSETS
        .iter()
        .find(|(subset, _)| subset == name)
        .ok_or_else(|| {
          let names = SUBSETS
            .iter()
            .map(|(name, _)| *name)
            .collect::<Vec<_>>()
            .join(", ");
          format!("unknown subset {name:?}; pick from all, {names}")
        })?;

      ranges.extend(subset.iter().cloned());
    }

    let symbols = HYPIXEL_SYMBOLS.chars().map(u32::from).collect();

    Ok(Self {
      all,
      ranges,
      symbols,
    })
  }

  pub fn contains(&self, codepoint: u32) -> bool {
    self.all
      || self.symbols.contains(&codepoint)
      || self.ranges.iter().any(|range| range.contains(&codepoint))
  }
}
