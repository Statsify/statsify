use std::collections::hash_map::Entry;
use std::collections::{BTreeMap, HashMap};

use write_fonts::read::tables::glyf::CurvePoint;
use write_fonts::tables::cmap::Cmap;
use write_fonts::tables::gdef::Gdef;
use write_fonts::tables::glyf::{self, Bbox, Contour, GlyfLocaBuilder, SimpleGlyph};
use write_fonts::tables::gsub::{
  Gsub, Ligature, LigatureSet, LigatureSubst, SubstitutionLookup, SubstitutionLookupList,
};
use write_fonts::tables::head::{Flags, Head, MacStyle};
use write_fonts::tables::hhea::Hhea;
use write_fonts::tables::hmtx::{Hmtx, LongMetric};
use write_fonts::tables::layout::{
  Feature, FeatureList, FeatureRecord, LangSys, Lookup, LookupFlag, Script, ScriptList,
  ScriptRecord,
};
use write_fonts::tables::maxp::Maxp;
use write_fonts::tables::name::{Name, NameRecord};
use write_fonts::tables::os2::{Os2, SelectionFlags};
use write_fonts::tables::post::Post;
use write_fonts::types::{
  FWord, Fixed, GlyphId, GlyphId16, LongDateTime, NameId, Tag, UfWord, Version16Dot16,
};
use write_fonts::{FontBuilder, OffsetMarker};

use statsify_minecraft_font::{Glyph, SHEAR_RUN_PER_RISE, UNITS_PER_PIXEL};

use crate::Result;
use crate::outline::{Style, outline};

const PIXEL: i16 = UNITS_PER_PIXEL as i16;
const UNITS_PER_EM: u16 = 16 * PIXEL as u16;
const ASCENDER: i16 = 7 * PIXEL;
const DESCENDER: i16 = -2 * PIXEL;
const LOWEST_READABLE_PPEM: u16 = 16;
const VERSION: &str = "Version 1.000";
const DESIGNER: &str = "Jacob Koshy";
const DESIGNER_URL: &str = "https://github.com/jacobk999";
const BROTLI_QUALITY: usize = 11;
const MARK_GLYPH_CLASS: u16 = 3;
const DEFAULT_SCRIPT: Tag = Tag::new(b"DFLT");
const DEVANAGARI_SCRIPTS: [Tag; 2] = [Tag::new(b"dev2"), Tag::new(b"deva")];
const NUKTA_FORMS: Tag = Tag::new(b"nukt");
const NUKTA: char = '\u{093C}';

// Unicode excludes these from composition, so HarfBuzz splits them into consonant and nukta.
const NUKTA_LETTERS: [(char, char); 8] = [
  ('\u{0958}', '\u{0915}'),
  ('\u{0959}', '\u{0916}'),
  ('\u{095A}', '\u{0917}'),
  ('\u{095B}', '\u{091C}'),
  ('\u{095C}', '\u{0921}'),
  ('\u{095D}', '\u{0922}'),
  ('\u{095E}', '\u{092B}'),
  ('\u{095F}', '\u{092F}'),
];

// 1970-01-01 in the font's 1904 epoch, fixed so unchanged inputs give byte-identical fonts.
const TIMESTAMP: i64 = 2_082_844_800;

const WINDOWS_PLATFORM: u16 = 3;
const WINDOWS_UNICODE_BMP: u16 = 1;
const WINDOWS_ENGLISH_US: u16 = 0x0409;

pub struct GlyphSet<'a> {
  glyphs: Vec<&'a Glyph>,
  cmap: Vec<(char, GlyphId)>,
}

impl<'a> GlyphSet<'a> {
  pub fn new(source: &'a BTreeMap<char, Glyph>) -> Result<Self> {
    let mut ids = HashMap::new();
    let mut glyphs = Vec::new();
    let mut cmap = Vec::with_capacity(source.len());

    for (&character, glyph) in source {
      let id = match ids.entry(glyph) {
        Entry::Occupied(entry) => *entry.get(),
        Entry::Vacant(entry) => {
          glyphs.push(glyph);
          *entry.insert(GlyphId::new(glyphs.len() as u32))
        }
      };

      cmap.push((character, id));
    }

    if glyphs.len() >= usize::from(u16::MAX) {
      return Err(
        format!(
          "{} glyphs is over TrueType's limit; pick fewer subsets",
          glyphs.len() + 1
        )
        .into(),
      );
    }

    Ok(Self { glyphs, cmap })
  }

  pub fn len(&self) -> usize {
    self.glyphs.len() + 1
  }

  fn find_id(&self, character: char) -> Option<GlyphId> {
    self
      .cmap
      .iter()
      .find(|&&(mapped, _)| mapped == character)
      .map(|&(_, id)| id)
  }

  fn find_ink_top(&self, character: char, bounds: &[Option<Bbox>]) -> i16 {
    self
      .find_id(character)
      .and_then(|id| bounds[id.to_u32() as usize])
      .map_or(0, |bounds| bounds.y_max)
  }

  fn nukta_ligatures(&self) -> Result<Option<LigatureSubst>> {
    let Some(nukta) = self.find_id(NUKTA) else {
      return Ok(None);
    };
    let nukta = GlyphId16::try_from(nukta)?;

    let mut sets = BTreeMap::<GlyphId16, Vec<Ligature>>::new();
    for (letter, consonant) in NUKTA_LETTERS {
      if let (Some(letter), Some(consonant)) = (self.find_id(letter), self.find_id(consonant)) {
        sets
          .entry(consonant.try_into()?)
          .or_default()
          .push(Ligature::new(letter.try_into()?, vec![nukta]));
      }
    }

    if sets.is_empty() {
      return Ok(None);
    }

    let coverage = sets.keys().copied().collect();
    let sets = sets.into_values().map(LigatureSet::new).collect();
    Ok(Some(LigatureSubst::format_1(coverage, sets)))
  }
}

pub fn build(family: &str, style: Style, set: &GlyphSet, strikeout_top: i32) -> Result<Vec<u8>> {
  let mut glyf_builder = GlyfLocaBuilder::new();
  glyf_builder.add_glyph(&glyf::Glyph::Empty)?;

  let mut metrics = vec![LongMetric::new(0, 0)];
  let mut bounds = vec![None];
  let (mut max_points, mut max_contours) = (0, 0);

  for glyph in &set.glyphs {
    let outline = outline(glyph, style);
    let advance = u16::try_from(outline.advance)?;

    if outline.contours.is_empty() {
      glyf_builder.add_glyph(&glyf::Glyph::Empty)?;
      metrics.push(LongMetric::new(advance, 0));
      bounds.push(None);
      continue;
    }

    let contours = outline
      .contours
      .iter()
      .map(|contour| {
        contour
          .iter()
          .map(|&(x, y)| Ok(CurvePoint::on_curve(i16::try_from(x)?, i16::try_from(y)?)))
          .collect::<Result<Vec<_>>>()
          .map(Contour::from)
      })
      .collect::<Result<Vec<_>>>()?;

    let mut glyph = SimpleGlyph {
      contours,
      ..Default::default()
    };
    glyph.recompute_bounding_box();

    max_points = max_points.max(glyph.contours.iter().map(Contour::len).sum());
    max_contours = max_contours.max(glyph.contours.len());

    metrics.push(LongMetric::new(advance, glyph.bbox.x_min));
    bounds.push(Some(glyph.bbox));
    glyf_builder.add_glyph(&glyph)?;
  }

  let (glyf, loca, loca_format) = glyf_builder.build();
  let font_bounds = bounds
    .iter()
    .flatten()
    .copied()
    .reduce(Bbox::union)
    .unwrap_or_default();

  let ink = metrics
    .iter()
    .zip(&bounds)
    .filter_map(|(metric, bounds)| Some((metric.advance, (*bounds)?)));
  let min_left_side_bearing = ink
    .clone()
    .map(|(_, bounds)| bounds.x_min)
    .min()
    .unwrap_or(0);
  let min_right_side_bearing = ink
    .map(|(advance, bounds)| advance as i16 - bounds.x_max)
    .min()
    .unwrap_or(0);
  let advance_width_max = metrics
    .iter()
    .map(|metric| metric.advance)
    .max()
    .unwrap_or(0);
  let advances = metrics
    .iter()
    .map(|metric| i32::from(metric.advance))
    .filter(|&advance| advance > 0);
  let average_advance = advances.clone().sum::<i32>() / advances.count().max(1) as i32;

  let (caret_slope_rise, caret_slope_run, italic_angle) = if style.is_italic() {
    let angle = (1.0 / f64::from(SHEAR_RUN_PER_RISE)).atan().to_degrees();
    (SHEAR_RUN_PER_RISE as i16, 1, -angle)
  } else {
    (1, 0, 0.0)
  };

  let mut mac_style = MacStyle::empty();
  let mut selection = SelectionFlags::USE_TYPO_METRICS;

  if style.is_bold() {
    mac_style |= MacStyle::BOLD;
    selection |= SelectionFlags::BOLD;
  }

  if style.is_italic() {
    mac_style |= MacStyle::ITALIC;
    selection |= SelectionFlags::ITALIC;
  }

  if !style.is_bold() && !style.is_italic() {
    selection |= SelectionFlags::REGULAR;
  }

  let head = Head::new(
    Fixed::from_f64(1.0),
    0,
    Flags::BASELINE_AT_Y_0 | Flags::LSB_AT_X_0,
    UNITS_PER_EM,
    LongDateTime::new(TIMESTAMP),
    LongDateTime::new(TIMESTAMP),
    font_bounds.x_min,
    font_bounds.y_min,
    font_bounds.x_max,
    font_bounds.y_max,
    mac_style,
    LOWEST_READABLE_PPEM,
    loca_format as i16,
  );

  let hhea = Hhea::new(
    FWord::new(ASCENDER),
    FWord::new(DESCENDER),
    FWord::new(0),
    UfWord::new(advance_width_max),
    FWord::new(min_left_side_bearing),
    FWord::new(min_right_side_bearing),
    FWord::new(font_bounds.x_max),
    caret_slope_rise,
    caret_slope_run,
    0,
    u16::try_from(metrics.len())?,
  );

  let maxp = Maxp {
    num_glyphs: u16::try_from(set.len())?,
    max_points: Some(u16::try_from(max_points)?),
    max_contours: Some(u16::try_from(max_contours)?),
    max_composite_points: Some(0),
    max_composite_contours: Some(0),
    max_zones: Some(2),
    max_twilight_points: Some(0),
    max_storage: Some(0),
    max_function_defs: Some(0),
    max_instruction_defs: Some(0),
    max_stack_elements: Some(0),
    max_size_of_instructions: Some(0),
    max_component_elements: Some(0),
    max_component_depth: Some(0),
  };

  let bmp = set
    .cmap
    .iter()
    .map(|&(character, _)| u32::from(character).min(0xFFFF) as u16);

  let os2 = Os2 {
    x_avg_char_width: i16::try_from(average_advance)?,
    us_weight_class: if style.is_bold() { 700 } else { 400 },
    us_width_class: 5,
    y_strikeout_size: PIXEL,
    y_strikeout_position: i16::try_from(strikeout_top)?,
    ach_vend_id: Tag::new(b"NONE"),
    fs_selection: selection,
    us_first_char_index: bmp.clone().min().unwrap_or(0),
    us_last_char_index: bmp.max().unwrap_or(0),
    s_typo_ascender: ASCENDER,
    s_typo_descender: DESCENDER,
    s_typo_line_gap: 0,
    us_win_ascent: font_bounds.y_max.max(ASCENDER) as u16,
    us_win_descent: (-font_bounds.y_min).max(-DESCENDER) as u16,
    ul_code_page_range_1: Some(0),
    ul_code_page_range_2: Some(0),
    sx_height: Some(set.find_ink_top('x', &bounds)),
    s_cap_height: Some(set.find_ink_top('H', &bounds)),
    us_default_char: Some(0),
    us_break_char: Some(u16::from(b' ')),
    us_max_context: Some(0),
    ..Default::default()
  };

  let subfamily = style.name();
  let postscript_name = format!("{}-{}", family.replace(' ', ""), subfamily.replace(' ', ""));

  let names = [
    (NameId::FAMILY_NAME, family.to_string()),
    (NameId::SUBFAMILY_NAME, subfamily.to_string()),
    (NameId::UNIQUE_ID, format!("{VERSION};{postscript_name}")),
    (NameId::FULL_NAME, format!("{family} {subfamily}")),
    (NameId::VERSION_STRING, VERSION.to_string()),
    (NameId::POSTSCRIPT_NAME, postscript_name),
    (NameId::DESIGNER, DESIGNER.to_string()),
    (NameId::DESIGNER_URL, DESIGNER_URL.to_string()),
  ];

  let name = Name::new(
    names
      .into_iter()
      .map(|(id, string)| {
        NameRecord::new(
          WINDOWS_PLATFORM,
          WINDOWS_UNICODE_BMP,
          WINDOWS_ENGLISH_US,
          id,
          OffsetMarker::new(string),
        )
      })
      .collect(),
  );

  let mut post = Post::new(
    Fixed::from_f64(italic_angle),
    FWord::new(-PIXEL),
    FWord::new(PIXEL),
    0,
    0,
    0,
    0,
    0,
  );
  post.version = Version16Dot16::VERSION_3_0;

  let cmap = Cmap::from_mappings(set.cmap.iter().copied())?;

  let marks = set
    .glyphs
    .iter()
    .zip(1..)
    .filter(|(glyph, _)| glyph.hang.is_some())
    .map(|(_, id)| (GlyphId16::new(id), MARK_GLYPH_CLASS));
  let gdef = Gdef::new(Some(marks.collect()), None, None, None);

  // HarfBuzz shapes a script missing from this list, like the Tai Tham icons, with its default
  // shaper, which inserts no dotted circles.
  let mut scripts = vec![ScriptRecord::new(
    DEFAULT_SCRIPT,
    Script::new(Some(LangSys::default()), Vec::new()),
  )];
  let mut features = Vec::new();
  let mut lookups = Vec::new();

  if let Some(nukta_ligatures) = set.nukta_ligatures()? {
    scripts.extend(
      DEVANAGARI_SCRIPTS
        .map(|tag| ScriptRecord::new(tag, Script::new(Some(LangSys::new(vec![0])), Vec::new()))),
    );
    features.push(FeatureRecord::new(NUKTA_FORMS, Feature::new(None, vec![0])));
    lookups.push(SubstitutionLookup::Ligature(Lookup::new(
      LookupFlag::empty(),
      vec![nukta_ligatures],
    )));
  }

  let gsub = Gsub::new(
    ScriptList::new(scripts),
    FeatureList::new(features),
    SubstitutionLookupList::new(lookups),
  );

  let mut font = FontBuilder::new();
  font
    .add_table(&head)?
    .add_table(&hhea)?
    .add_table(&maxp)?
    .add_table(&os2)?
    .add_table(&Hmtx::new(metrics, Vec::new()))?
    .add_table(&cmap)?
    .add_table(&gdef)?
    .add_table(&gsub)?
    .add_table(&loca)?
    .add_table(&glyf)?
    .add_table(&name)?
    .add_table(&post)?;

  woofwoof::compress(&font.build(), "", BROTLI_QUALITY, true)
    .ok_or_else(|| "WOFF2 compression failed".into())
}
