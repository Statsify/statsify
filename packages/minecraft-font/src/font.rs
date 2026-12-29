use std::collections::{BTreeMap, HashMap};

use write_fonts::read::tables::glyf::CurvePoint;
use write_fonts::tables::cmap::Cmap;
use write_fonts::tables::gdef::Gdef;
use write_fonts::tables::glyf::{self, Bbox, Contour, Glyf, GlyfLocaBuilder, SimpleGlyph};
use write_fonts::tables::gsub::{
  Gsub, Ligature, LigatureSet, LigatureSubst, SubstitutionLookup, SubstitutionLookupList,
};
use write_fonts::tables::head::{Head, MacStyle};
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
use write_fonts::types::{FWord, GlyphId, GlyphId16, NameId, Tag, Version16Dot16};
use write_fonts::{FontBuilder, OffsetMarker};

use crate::Result;
use crate::glyph::{Glyph, UNITS_PER_PIXEL};
use crate::outline::{Outline, Style, outline};

const PIXEL: i16 = UNITS_PER_PIXEL as i16;
const UNITS_PER_EM: u16 = 16 * PIXEL as u16;
const ASCENDER: i16 = 7 * PIXEL;
const DESCENDER: i16 = -2 * PIXEL;
const STRIKEOUT_TOP: i16 = 4 * PIXEL;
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

const WINDOWS_PLATFORM: u16 = 3;
const WINDOWS_UNICODE_BMP: u16 = 1;
const WINDOWS_ENGLISH_US: u16 = 0x0409;

pub struct GlyphSet<'a> {
  glyphs: Vec<&'a Glyph>,
  cmap: Vec<(char, GlyphId)>,
}

impl<'a> GlyphSet<'a> {
  pub fn new(source: &'a BTreeMap<char, Glyph>) -> Self {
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

    Self { glyphs, cmap }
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

    let mut sets = BTreeMap::<GlyphId16, LigatureSet>::new();
    for (letter, consonant) in NUKTA_LETTERS {
      if let (Some(letter), Some(consonant)) = (self.find_id(letter), self.find_id(consonant)) {
        let ligature = Ligature::new(letter.try_into()?, vec![nukta]);
        sets.insert(consonant.try_into()?, LigatureSet::new(vec![ligature]));
      }
    }

    let coverage = sets.keys().copied().collect();
    let sets = sets.into_values().collect();
    Ok(Some(LigatureSubst::format_1(coverage, sets)))
  }
}

struct Outlines {
  glyf: Glyf,
  loca: Loca,
  loca_format: LocaFormat,
  metrics: Vec<LongMetric>,
  font_bounds: Bbox,
  max_points: usize,
  max_contours: usize,
}

impl Outlines {
  fn new(set: &GlyphSet, style: Style) -> Result<Self> {
    let mut builder = GlyfLocaBuilder::new();
    builder.add_glyph(&glyf::Glyph::Empty)?;

    let mut metrics = vec![LongMetric::new(0, 0)];
    let mut font_bounds: Option<Bbox> = None;
    let (mut max_points, mut max_contours) = (0, 0);

    for glyph in &set.glyphs {
      let Outline { contours, advance } = outline(glyph, style);
      let advance = u16::try_from(advance)?;

      if contours.is_empty() {
        builder.add_glyph(&glyf::Glyph::Empty)?;
        metrics.push(LongMetric::new(advance, 0));
        continue;
      }

      let mut simple_glyph = SimpleGlyph::default();

      for points in &contours {
        simple_glyph.contours.push(contour(points)?);
      }

      simple_glyph.recompute_bounding_box();
      builder.add_glyph(&simple_glyph)?;

      let bounds = simple_glyph.bbox;
      let points = simple_glyph.contours.iter().map(Contour::len).sum();
      max_points = max_points.max(points);
      max_contours = max_contours.max(contours.len());

      metrics.push(LongMetric::new(advance, bounds.x_min));
      font_bounds = Some(font_bounds.map_or(bounds, |all| all.union(bounds)));
    }

    let (glyf, loca, loca_format) = builder.build();

    Ok(Self {
      glyf,
      loca,
      loca_format,
      metrics,
      font_bounds: font_bounds.unwrap_or_default(),
      max_points,
      max_contours,
    })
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

  font.add_table(&head(&outlines, style))?;
  font.add_table(&hhea(set)?)?;
  font.add_table(&maxp(&outlines, set)?)?;
  font.add_table(&os2(style))?;
  font.add_table(&Hmtx::new(outlines.metrics, Vec::new()))?;
  font.add_table(&Cmap::from_mappings(set.cmap.iter().copied())?)?;
  font.add_table(&gdef(set))?;
  font.add_table(&gsub(set)?)?;
  font.add_table(&outlines.loca)?;
  font.add_table(&outlines.glyf)?;
  font.add_table(&name(family, style))?;
  font.add_table(&post())?;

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

  Head {
    units_per_em: UNITS_PER_EM,
    x_min: bounds.x_min,
    y_min: bounds.y_min,
    x_max: bounds.x_max,
    y_max: bounds.y_max,
    mac_style,
    index_to_loc_format: outlines.loca_format as i16,
    ..Default::default()
  }
}

fn hhea(set: &GlyphSet) -> Result<Hhea> {
  Ok(Hhea {
    ascender: FWord::new(ASCENDER),
    descender: FWord::new(DESCENDER),
    caret_slope_rise: 1,
    number_of_h_metrics: u16::try_from(set.len())?,
    ..Default::default()
  })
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

fn os2(style: Style) -> Os2 {
  let style_flags = match style {
    Style::Regular => SelectionFlags::REGULAR,
    Style::Bold => SelectionFlags::BOLD,
    Style::Italic => SelectionFlags::ITALIC,
    Style::BoldItalic => SelectionFlags::BOLD | SelectionFlags::ITALIC,
  };

  Os2 {
    us_weight_class: if style.is_bold() { 700 } else { 400 },
    y_strikeout_size: PIXEL,
    y_strikeout_position: STRIKEOUT_TOP,
    fs_selection: style_flags,
    s_typo_ascender: ASCENDER,
    s_typo_descender: DESCENDER,
    us_win_ascent: ASCENDER as u16,
    us_win_descent: -DESCENDER as u16,
    ..Default::default()
  }
}

fn name(family: &str, style: Style) -> Name {
  let names = [
    (NameId::FAMILY_NAME, family),
    (NameId::SUBFAMILY_NAME, style.name()),
    (NameId::DESIGNER, DESIGNER),
    (NameId::DESIGNER_URL, DESIGNER_URL),
  ];

  let records = names.map(|(id, string)| {
    NameRecord::new(
      WINDOWS_PLATFORM,
      WINDOWS_UNICODE_BMP,
      WINDOWS_ENGLISH_US,
      id,
      OffsetMarker::new(string.to_string()),
    )
  });

  Name::new(records.into())
}

fn post() -> Post {
  Post {
    version: Version16Dot16::VERSION_3_0,
    underline_position: FWord::new(-PIXEL),
    underline_thickness: FWord::new(PIXEL),
    ..Default::default()
  }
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
