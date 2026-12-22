use std::collections::{BTreeMap, HashMap};

use write_fonts::read::tables::glyf::CurvePoint;
use write_fonts::tables::cmap::Cmap;
use write_fonts::tables::gdef::Gdef;
use write_fonts::tables::glyf::{self, Bbox, Contour, Glyf, GlyfLocaBuilder, SimpleGlyph};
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
use write_fonts::tables::loca::{Loca, LocaFormat};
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
const STRIKEOUT_TOP: i16 = 4 * PIXEL;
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

// HarfBuzz splits these composition exclusions into consonant and nukta.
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

const UNIX_EPOCH: LongDateTime = LongDateTime::new(2_082_844_800);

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
      let id = *ids.entry(glyph).or_insert_with(|| {
        glyphs.push(glyph);
        GlyphId::new(glyphs.len() as u32)
      });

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
    let mapping = self.cmap.iter().find(|(mapped, _)| *mapped == character);
    mapping.map(|&(_, id)| id)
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

/// Every glyph as TrueType stores it, with the measurements the other tables repeat.
struct Outlines {
  glyf: Glyf,
  loca: Loca,
  loca_format: LocaFormat,
  metrics: Vec<LongMetric>,
  /// Each glyph's ink, or none for one that draws nothing.
  bounds: Vec<Option<Bbox>>,
  font_bounds: Bbox,
  max_points: usize,
  max_contours: usize,
}

impl Outlines {
  fn new(set: &GlyphSet, style: Style) -> Result<Self> {
    let mut builder = GlyfLocaBuilder::new();
    builder.add_glyph(&glyf::Glyph::Empty)?;

    let mut metrics = vec![LongMetric::new(0, 0)];
    let mut bounds = vec![None];
    let mut font_bounds: Option<Bbox> = None;
    let (mut max_points, mut max_contours) = (0, 0);

    for glyph in &set.glyphs {
      let outline = outline(glyph, style);
      let advance = u16::try_from(outline.advance)?;

      if outline.contours.is_empty() {
        builder.add_glyph(&glyf::Glyph::Empty)?;
        metrics.push(LongMetric::new(advance, 0));
        bounds.push(None);
        continue;
      }

      let mut glyph = SimpleGlyph::default();

      for points in &outline.contours {
        glyph.contours.push(contour(points)?);
      }

      glyph.recompute_bounding_box();
      builder.add_glyph(&glyph)?;

      let points = glyph.contours.iter().map(Contour::len).sum();
      max_points = max_points.max(points);
      max_contours = max_contours.max(glyph.contours.len());

      metrics.push(LongMetric::new(advance, glyph.bbox.x_min));
      bounds.push(Some(glyph.bbox));
      font_bounds = Some(font_bounds.map_or(glyph.bbox, |all| all.union(glyph.bbox)));
    }

    let (glyf, loca, loca_format) = builder.build();

    Ok(Self {
      glyf,
      loca,
      loca_format,
      metrics,
      bounds,
      font_bounds: font_bounds.unwrap_or_default(),
      max_points,
      max_contours,
    })
  }

  fn ink_top(&self, id: Option<GlyphId>) -> i16 {
    let bounds = id.and_then(|id| self.bounds[id.to_u32() as usize]);
    bounds.map_or(0, |bounds| bounds.y_max)
  }

  fn average_advance(&self) -> i32 {
    let advances = self.metrics.iter().map(|metric| i32::from(metric.advance));
    let widths: Vec<_> = advances.filter(|&advance| advance > 0).collect();

    widths.iter().sum::<i32>() / widths.len().max(1) as i32
  }
}

fn contour(points: &[(i32, i32)]) -> Result<Contour> {
  let mut contour = Vec::with_capacity(points.len());

  for &(x, y) in points {
    contour.push(CurvePoint::on_curve(i16::try_from(x)?, i16::try_from(y)?));
  }

  Ok(contour.into())
}

pub fn build(family: &str, style: Style, set: &GlyphSet) -> Result<Vec<u8>> {
  let outlines = Outlines::new(set, style)?;
  let mut font = FontBuilder::new();

  font
    .add_table(&head(&outlines, style))?
    .add_table(&hhea(&outlines, style)?)?
    .add_table(&maxp(&outlines, set)?)?
    .add_table(&os2(&outlines, style, set)?)?
    .add_table(&Hmtx::new(outlines.metrics, Vec::new()))?
    .add_table(&Cmap::from_mappings(set.cmap.iter().copied())?)?
    .add_table(&gdef(set))?
    .add_table(&gsub(set)?)?
    .add_table(&outlines.loca)?
    .add_table(&outlines.glyf)?
    .add_table(&name(family, style))?
    .add_table(&post(style))?;

  woofwoof::compress(&font.build(), "", BROTLI_QUALITY, true)
    .ok_or_else(|| "WOFF2 compression failed".into())
}

fn head(outlines: &Outlines, style: Style) -> Head {
  let bounds = outlines.font_bounds;
  let mut mac_style = MacStyle::empty();

  if style.is_bold() {
    mac_style |= MacStyle::BOLD;
  }

  if style.is_italic() {
    mac_style |= MacStyle::ITALIC;
  }

  Head::new(
    Fixed::from_f64(1.0),
    0,
    Flags::BASELINE_AT_Y_0 | Flags::LSB_AT_X_0,
    UNITS_PER_EM,
    UNIX_EPOCH,
    UNIX_EPOCH,
    bounds.x_min,
    bounds.y_min,
    bounds.x_max,
    bounds.y_max,
    mac_style,
    LOWEST_READABLE_PPEM,
    outlines.loca_format as i16,
  )
}

fn hhea(outlines: &Outlines, style: Style) -> Result<Hhea> {
  let metrics = &outlines.metrics;
  let widest = metrics.iter().map(|metric| metric.advance).max();
  let mut left_bearings = Vec::new();
  let mut right_bearings = Vec::new();

  for (metric, bounds) in metrics.iter().zip(&outlines.bounds) {
    if let Some(bounds) = bounds {
      left_bearings.push(bounds.x_min);
      right_bearings.push(metric.advance as i16 - bounds.x_max);
    }
  }

  let (caret_rise, caret_run) = if style.is_italic() {
    (SHEAR_RUN_PER_RISE as i16, 1)
  } else {
    (1, 0)
  };

  Ok(Hhea::new(
    FWord::new(ASCENDER),
    FWord::new(DESCENDER),
    FWord::new(0),
    UfWord::new(widest.unwrap_or(0)),
    FWord::new(left_bearings.into_iter().min().unwrap_or(0)),
    FWord::new(right_bearings.into_iter().min().unwrap_or(0)),
    FWord::new(outlines.font_bounds.x_max),
    caret_rise,
    caret_run,
    0,
    u16::try_from(metrics.len())?,
  ))
}

fn maxp(outlines: &Outlines, set: &GlyphSet) -> Result<Maxp> {
  Ok(Maxp {
    num_glyphs: u16::try_from(set.len())?,
    max_points: Some(u16::try_from(outlines.max_points)?),
    max_contours: Some(u16::try_from(outlines.max_contours)?),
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
  })
}

fn os2(outlines: &Outlines, style: Style, set: &GlyphSet) -> Result<Os2> {
  let bounds = outlines.font_bounds;

  let style_flags = match style {
    Style::Regular => SelectionFlags::REGULAR,
    Style::Bold => SelectionFlags::BOLD,
    Style::Italic => SelectionFlags::ITALIC,
    Style::BoldItalic => SelectionFlags::BOLD | SelectionFlags::ITALIC,
  };

  // The cmap is in codepoint order
  let first = set.cmap.first().map_or(0, |&(first, _)| first.into());
  let last = set.cmap.last().map_or(0, |&(last, _)| last.into());

  Ok(Os2 {
    x_avg_char_width: i16::try_from(outlines.average_advance())?,
    us_weight_class: if style.is_bold() { 700 } else { 400 },
    us_width_class: 5,
    y_strikeout_size: PIXEL,
    y_strikeout_position: STRIKEOUT_TOP,
    ach_vend_id: Tag::new(b"NONE"),
    fs_selection: SelectionFlags::USE_TYPO_METRICS | style_flags,
    us_first_char_index: to_bmp(first),
    us_last_char_index: to_bmp(last),
    s_typo_ascender: ASCENDER,
    s_typo_descender: DESCENDER,
    s_typo_line_gap: 0,
    us_win_ascent: bounds.y_max.max(ASCENDER) as u16,
    us_win_descent: (-bounds.y_min).max(-DESCENDER) as u16,
    ul_code_page_range_1: Some(0),
    ul_code_page_range_2: Some(0),
    sx_height: Some(outlines.ink_top(set.find_id('x'))),
    s_cap_height: Some(outlines.ink_top(set.find_id('H'))),
    us_default_char: Some(0),
    us_break_char: Some(u16::from(b' ')),
    us_max_context: Some(0),
    ..Default::default()
  })
}

/// OS/2 gives a codepoint past U+FFFF as U+FFFF.
fn to_bmp(codepoint: u32) -> u16 {
  u16::try_from(codepoint).unwrap_or(u16::MAX)
}

fn name(family: &str, style: Style) -> Name {
  let subfamily = style.name();
  let postscript_name = format!("{family}-{subfamily}").replace(' ', "");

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

  let records = names.map(|(id, string)| {
    NameRecord::new(
      WINDOWS_PLATFORM,
      WINDOWS_UNICODE_BMP,
      WINDOWS_ENGLISH_US,
      id,
      OffsetMarker::new(string),
    )
  });

  Name::new(records.into())
}

fn post(style: Style) -> Post {
  let slant = (1.0 / f64::from(SHEAR_RUN_PER_RISE)).atan().to_degrees();
  let italic_angle = if style.is_italic() { -slant } else { 0.0 };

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
  post
}

fn gdef(set: &GlyphSet) -> Gdef {
  let glyphs = set.glyphs.iter().zip(1..);
  let marks = glyphs.filter(|(glyph, _)| glyph.hang.is_some());
  let classes = marks.map(|(_, id)| (GlyphId16::new(id), MARK_GLYPH_CLASS));

  Gdef::new(Some(classes.collect()), None, None, None)
}

fn gsub(set: &GlyphSet) -> Result<Gsub> {
  // Unlisted scripts, like the Tai Tham icons, get HarfBuzz's default shaper and no dotted circles.
  let mut scripts = vec![script(DEFAULT_SCRIPT, LangSys::default())];
  let mut features = Vec::new();
  let mut lookups = Vec::new();

  if let Some(nukta_ligatures) = set.nukta_ligatures()? {
    scripts.extend(DEVANAGARI_SCRIPTS.map(|tag| script(tag, LangSys::new(vec![0]))));
    features.push(FeatureRecord::new(NUKTA_FORMS, Feature::new(None, vec![0])));
    lookups.push(SubstitutionLookup::Ligature(Lookup::new(
      LookupFlag::empty(),
      vec![nukta_ligatures],
    )));
  }

  Ok(Gsub::new(
    ScriptList::new(scripts),
    FeatureList::new(features),
    SubstitutionLookupList::new(lookups),
  ))
}

fn script(tag: Tag, language: LangSys) -> ScriptRecord {
  ScriptRecord::new(tag, Script::new(Some(language), Vec::new()))
}
