use serde::{Deserialize, Serialize};
use serde_json::Value;
use statsify_minecraft_models::{bake_quads, GuiLight, Version};

use crate::legacy::max_damage;
use crate::pack::{asset_path, namespaced, split_id, without_namespace, Layout};
use crate::raster::{compose, transform_quads, Quad, Transform, Transformation};
use crate::tint::TintSource;
use crate::{Error, ItemStack, PackStack, Result};

// 1.8.9 turned every 3D item like a block in code, before its gui transform
const LEGACY_TURN: statsify_minecraft_models::Transform = statsify_minecraft_models::Transform {
  rotation: [30.0, 225.0, 0.0],
  translation: [0.0; 3],
  scale: [0.625; 3],
};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Model {
  pub generated: bool,
  pub textures: Vec<String>,
  pub quads: Vec<Quad>,
  pub gui: Option<Transform>,
  #[serde(with = "GuiLightName")]
  pub gui_light: GuiLight,
}

#[derive(Serialize, Deserialize)]
#[serde(remote = "GuiLight", rename_all = "lowercase")]
enum GuiLightName {
  Side,
  Front,
}

/// A model 26.3 draws in code.
#[derive(Serialize, Deserialize)]
pub(crate) struct Special {
  pub kind: String,
  /// A head's mob.
  pub variant: Option<String>,
  pub texture: Option<String>,
  pub color: Option<String>,
  pub transformation: Transformation,
}

#[derive(Serialize, Deserialize)]
pub(crate) struct Layer {
  pub model: Model,
  pub tints: Vec<TintSource>,
  pub special: Option<Special>,
}

impl Layer {
  pub(crate) fn texture_ids(&self) -> &[String] {
    match self.special {
      Some(_) => &[],
      None => &self.model.textures,
    }
  }
}

/// An item's layers, or both sets when its definition starts with a `has_component` condition.
#[derive(Serialize, Deserialize)]
#[serde(untagged)]
pub(crate) enum ItemLayers {
  Layers(Vec<Layer>),
  Branches {
    component: String,
    on_true: Vec<Layer>,
    on_false: Vec<Layer>,
  },
}

impl ItemLayers {
  pub(crate) fn for_item(&self, item: &ItemStack) -> &[Layer] {
    match self {
      Self::Layers(layers) => layers,
      Self::Branches {
        component,
        on_true,
        on_false,
      } => {
        if has_component(item, component) {
          on_true
        } else {
          on_false
        }
      }
    }
  }

  pub(crate) fn all(&self) -> impl Iterator<Item = &Layer> {
    let (first, second): (&[Layer], &[Layer]) = match self {
      Self::Layers(layers) => (layers, &[]),
      Self::Branches {
        on_true, on_false, ..
      } => (on_true, on_false),
    };

    first.iter().chain(second)
  }
}

/// Of the components a `has_component` condition can ask for, Hypixel's items only have a dye.
fn has_component(item: &ItemStack, component: &str) -> bool {
  component == "minecraft:dyed_color" && item.color.is_some()
}

/// The layers an item draws, bottom first.
pub(crate) fn resolve(stack: &PackStack, item: &ItemStack) -> Result<Vec<Layer>> {
  let resolver = Resolver {
    stack,
    item,
    id: item.item_model.as_deref().unwrap_or(&item.id),
  };

  let definition = resolver.definition()?;
  resolver.layers(resolver.field(&definition, "model")?, None)
}

/// The layers an item id draws, keeping both branches of a `has_component` condition at its root.
pub(crate) fn item_layers(stack: &PackStack, id: &str) -> Result<ItemLayers> {
  let item = ItemStack {
    id: id.to_string(),
    ..ItemStack::default()
  };
  let resolver = Resolver {
    stack,
    item: &item,
    id,
  };

  let definition = resolver.definition()?;
  let model = resolver.field(&definition, "model")?;
  let branches = id_field(model, "type").as_deref() == Some("minecraft:condition")
    && id_field(model, "property").as_deref() == Some("minecraft:has_component");

  let Some(component) = id_field(model, "component").filter(|_| branches) else {
    return Ok(ItemLayers::Layers(resolver.layers(model, None)?));
  };

  let transformation = model.get("transformation");
  let branch = |key: &str| resolver.layers(resolver.field(model, key)?, transformation);

  Ok(ItemLayers::Branches {
    component,
    on_true: branch("on_true")?,
    on_false: branch("on_false")?,
  })
}

fn id_field(value: &Value, key: &str) -> Option<String> {
  value.get(key).and_then(Value::as_str).map(namespaced)
}

fn includes_gui(when: &Value) -> bool {
  match when {
    Value::Array(contexts) => contexts.iter().any(|context| context == "gui"),
    context => context == "gui",
  }
}

/// Reads SNBT such as `{mode:1,active:true}`, with booleans as its 1 and 0.
fn parse_custom_data(snbt: &str) -> Option<Vec<(&str, i64)>> {
  let entries = snbt.trim().strip_prefix('{')?.strip_suffix('}')?;

  entries
    .split(',')
    .map(|entry| {
      let (key, value) = entry.split_once(':')?;

      let value = match value.trim() {
        "true" => 1,
        "false" => 0,
        number => number.parse().ok()?,
      };

      Some((key.trim().trim_matches(['"', '\'']), value))
    })
    .collect()
}

struct Resolver<'a> {
  stack: &'a PackStack,
  item: &'a ItemStack,
  id: &'a str,
}

impl Resolver<'_> {
  fn definition(&self) -> Result<Value> {
    let path = asset_path(&namespaced(self.id), "items", ".json");

    self
      .stack
      .json(&path)?
      .ok_or_else(|| Error::MissingDefinition(path))
  }

  fn invalid(&self, reason: impl Into<String>) -> Error {
    Error::InvalidDefinition {
      item: self.id.to_string(),
      reason: reason.into(),
    }
  }

  fn field<'v>(&self, value: &'v Value, key: &str) -> Result<&'v Value> {
    value
      .get(key)
      .ok_or_else(|| self.invalid(format!("{key} is missing")))
  }

  fn string<'v>(&self, value: &'v Value, key: &str) -> Result<&'v str> {
    self
      .field(value, key)?
      .as_str()
      .ok_or_else(|| self.invalid(format!("{key} isn't a string")))
  }

  fn layers(&self, model: &Value, transformation: Option<&Value>) -> Result<Vec<Layer>> {
    let kind = id_field(model, "type");
    let transformation = model.get("transformation").or(transformation);

    match kind.as_deref() {
      Some("minecraft:model") => Ok(vec![self.model_layer(model, transformation)?]),
      Some("minecraft:special") => Ok(vec![self.special_layer(model, transformation)?]),
      Some("minecraft:composite") => self.composite_layers(model, transformation),
      Some("minecraft:condition") => self.layers(self.condition_model(model)?, transformation),
      Some("minecraft:select") => self.layers(self.select_model(model)?, transformation),
      Some("minecraft:range_dispatch") => self.layers(self.range_model(model)?, transformation),
      Some("minecraft:empty" | "minecraft:bundle/selected_item") => Ok(Vec::new()),
      _ => Err(self.invalid(format!("unknown item model type {kind:?}"))),
    }
  }

  fn model_layer(&self, model: &Value, transformation: Option<&Value>) -> Result<Layer> {
    let mut tints = Vec::new();
    let sources = model.get("tints").and_then(Value::as_array);

    for tint in sources.into_iter().flatten() {
      tints.push(TintSource::parse(tint).map_err(|reason| self.invalid(reason))?);
    }

    let id = self.item_model_id(self.string(model, "model")?);
    let mut baked = self.model(&id)?;

    if let Some(transformation) = self.transformation(transformation)? {
      transform_quads(&mut baked.quads, &transformation);
    }

    Ok(Layer {
      model: baked,
      tints,
      special: None,
    })
  }

  fn special_layer(&self, model: &Value, transformation: Option<&Value>) -> Result<Layer> {
    let special = self.field(model, "model")?;
    let text = |key: &str| special.get(key).and_then(Value::as_str).map(str::to_string);

    Ok(Layer {
      model: self.model(self.string(model, "base")?)?,
      tints: Vec::new(),
      special: Some(Special {
        kind: id_field(special, "type").unwrap_or_default(),
        variant: text("kind"),
        texture: text("texture"),
        color: text("color"),
        transformation: self.transformation(transformation)?.unwrap_or_default(),
      }),
    })
  }

  fn composite_layers(&self, model: &Value, transformation: Option<&Value>) -> Result<Vec<Layer>> {
    let mut layers = Vec::new();

    for child in self.children(model, "models")? {
      layers.extend(self.layers(child, transformation)?);
    }

    Ok(layers)
  }

  fn condition_model<'v>(&self, model: &'v Value) -> Result<&'v Value> {
    if self.condition(model)? {
      self.field(model, "on_true")
    } else {
      self.field(model, "on_false")
    }
  }

  // Hypixel's items set no select property but the display context
  fn select_model<'v>(&self, model: &'v Value) -> Result<&'v Value> {
    let property = id_field(model, "property");
    let mut selected = model.get("fallback");

    if property.as_deref() == Some("minecraft:display_context") {
      let cases = model.get("cases").and_then(Value::as_array);
      let is_gui = |case: &&Value| case.get("when").is_some_and(includes_gui);
      let case = cases.into_iter().flatten().find(is_gui);

      selected = case.and_then(|case| case.get("model")).or(selected);
    }

    selected.ok_or_else(|| self.invalid(format!("it has no model for {property:?}")))
  }

  /// The model a compass, clock or bow has at 0.
  fn range_model<'v>(&self, model: &'v Value) -> Result<&'v Value> {
    let entries = model.get("entries").and_then(Value::as_array);

    let reached = entries.into_iter().flatten().filter_map(|entry| {
      let threshold = entry.get("threshold")?.as_f64()?;
      (threshold <= 0.0).then_some((threshold, entry))
    });

    let highest = reached.max_by(|(a, _), (b, _)| a.total_cmp(b));

    highest
      .and_then(|(_, entry)| entry.get("model"))
      .or_else(|| model.get("fallback"))
      .ok_or_else(|| self.invalid("it has no model for 0"))
  }

  // 26.3 also takes a list of 16 matrix numbers here, which draws untransformed
  fn transformation(&self, value: Option<&Value>) -> Result<Option<Transformation>> {
    match value {
      Some(value @ Value::Object(_)) => Transformation::deserialize(value)
        .map(Some)
        .map_err(|error| self.invalid(format!("transformation: {error}"))),
      _ => Ok(None),
    }
  }

  fn children<'v>(&self, value: &'v Value, key: &str) -> Result<&'v Vec<Value>> {
    self
      .field(value, key)?
      .as_array()
      .ok_or_else(|| self.invalid(format!("{key} isn't an array")))
  }

  /// Every condition without a case here is false for an item sitting in a slot.
  fn condition(&self, model: &Value) -> Result<bool> {
    let item = self.item;

    match id_field(model, "property").as_deref() {
      Some("minecraft:has_component") => {
        Ok(id_field(model, "component").is_some_and(|component| has_component(item, &component)))
      }

      Some("minecraft:component") => {
        let predicate = id_field(model, "predicate");
        Ok(predicate.as_deref() == Some("minecraft:custom_data") && self.has_custom_data(model)?)
      }

      Some("minecraft:broken") => Ok(max_damage(&item.id).is_some_and(|durability| {
        let damage = i64::from(item.damage.unwrap_or(0));
        !item.unbreakable.unwrap_or(false) && damage >= i64::from(durability) - 1
      })),

      _ => Ok(false),
    }
  }

  fn has_custom_data(&self, model: &Value) -> Result<bool> {
    let snbt = model
      .get("value")
      .and_then(Value::as_str)
      .ok_or_else(|| self.invalid("a custom_data condition isn't SNBT"))?;

    let expected = parse_custom_data(snbt)
      .ok_or_else(|| self.invalid(format!("{snbt} isn't a list of whole numbers and booleans")))?;

    let data = self.item.custom_data.as_ref();
    let number = |key: &str| data?.get(key)?.as_f64();

    for (key, value) in expected {
      if number(key) != Some(value as f64) {
        return Ok(false);
      }
    }

    Ok(true)
  }

  fn model(&self, id: &str) -> Result<Model> {
    let baked = bake_quads(self.stack, without_namespace(id), Version::Modern)?;

    let is_legacy = |name: &String| {
      let path = asset_path(name, "models", ".json");
      let pack = self.stack.find_pack(&[&path]);
      pack.is_some_and(|pack| pack.layout() == Layout::Legacy)
    };

    let turned = match baked.gui_from {
      Some(index) => is_legacy(&baked.chain[index]),
      None => baked.chain.iter().any(is_legacy),
    };

    let mut gui = baked.display.gui.map(Transform::from);

    if turned && !baked.generated {
      gui = Some(compose(&LEGACY_TURN.into(), &gui.unwrap_or_default()));
    }

    Ok(Model {
      generated: baked.generated,
      textures: baked.textures,
      quads: baked.quads.into_iter().map(Quad::from).collect(),
      gui,
      gui_light: baked.gui_light,
    })
  }

  /// 1.8.9 drew block items through their own item model and its gui transform.
  fn item_model_id(&self, selected: &str) -> String {
    let selected = namespaced(selected);

    if !split_id(&selected).1.starts_with("block/") {
      return selected;
    }

    let (namespace, name) = split_id(self.id);
    let legacy = format!("{namespace}:item/{name}");
    let legacy_path = asset_path(&legacy, "models", ".json");
    let selected_path = asset_path(&selected, "models", ".json");

    match self.stack.find_pack(&[&legacy_path, &selected_path]) {
      Some(pack) if pack.layout() == Layout::Legacy && pack.has(&legacy_path) => legacy,
      _ => selected,
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn reads_whole_numbers_and_booleans() {
    assert_eq!(
      parse_custom_data(r#"{ mode:3, "active":true, 'failed':false }"#),
      Some(vec![("mode", 3), ("active", 1), ("failed", 0)])
    );

    for unsupported in ["{tier:3b}", "{id:DAGGER}", "{nested:{a:1}}", "mode:1"] {
      assert_eq!(parse_custom_data(unsupported), None, "{unsupported}");
    }
  }
}
