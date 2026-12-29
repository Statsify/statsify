use serde::{Deserialize, Serialize};
use serde_json::Value;
use statsify_minecraft_models::{bake_quads, ModelQuads};

use crate::data::durability;
use crate::pack::{asset_path, namespaced, without_namespace};
use crate::raster::{transform_quads, Transformation};
use crate::tint::TintSource;
use crate::{DyeColor, Error, ItemStack, PackStack, Result};

#[derive(Serialize, Deserialize)]
pub(crate) struct Special {
  pub kind: String,
  pub variant: Option<String>,
  pub texture: Option<String>,
  pub color: Option<DyeColor>,
  pub transformation: Transformation,
}

#[derive(Serialize, Deserialize)]
pub(crate) struct Layer {
  pub model: ModelQuads,
  pub tints: Vec<TintSource>,
  pub special: Option<Special>,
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

pub(crate) fn resolve(stack: &PackStack, item: &ItemStack) -> Result<Vec<Layer>> {
  let resolver = Resolver {
    stack,
    item,
    id: item.item_model.as_deref().unwrap_or(&item.id),
  };

  let definition = resolver.definition()?;
  resolver.layers(resolver.field(&definition, "model")?)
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
    return Ok(ItemLayers::Layers(resolver.layers(model)?));
  };

  let branch = |key: &str| resolver.layers(resolver.field(model, key)?);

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

  fn layers(&self, model: &Value) -> Result<Vec<Layer>> {
    let kind = id_field(model, "type");

    match kind.as_deref() {
      Some("minecraft:model") => Ok(vec![self.model_layer(model)?]),
      Some("minecraft:special") => Ok(vec![self.special_layer(model)?]),
      Some("minecraft:composite") => self.composite_layers(model),
      Some("minecraft:condition") => self.layers(self.condition_model(model)?),
      Some("minecraft:select") => self.layers(self.select_model(model)?),
      Some("minecraft:range_dispatch") => self.layers(self.range_model(model)?),
      _ => Err(self.invalid(format!("unknown item model type {kind:?}"))),
    }
  }

  fn model_layer(&self, model: &Value) -> Result<Layer> {
    let mut tints = Vec::new();
    let sources = model.get("tints").and_then(Value::as_array);

    for tint in sources.into_iter().flatten() {
      tints.push(TintSource::parse(tint).map_err(|reason| self.invalid(reason))?);
    }

    let mut baked = self.model(self.string(model, "model")?)?;

    if let Some(transformation) = self.transformation(model)? {
      transform_quads(&mut baked.quads, &transformation);
    }

    Ok(Layer {
      model: baked,
      tints,
      special: None,
    })
  }

  fn special_layer(&self, model: &Value) -> Result<Layer> {
    let special = self.field(model, "model")?;
    let text = |key: &str| special.get(key).and_then(Value::as_str).map(str::to_string);
    let color = special.get("color").map(DyeColor::deserialize).transpose();

    Ok(Layer {
      model: self.model(self.string(model, "base")?)?,
      tints: Vec::new(),
      special: Some(Special {
        kind: id_field(special, "type").unwrap_or_default(),
        variant: text("kind"),
        texture: text("texture"),
        color: color.map_err(|error| self.invalid(error.to_string()))?,
        transformation: self.transformation(model)?.unwrap_or_default(),
      }),
    })
  }

  fn composite_layers(&self, model: &Value) -> Result<Vec<Layer>> {
    let models = self.field(model, "models")?.as_array();
    let mut layers = Vec::new();

    for child in models.ok_or_else(|| self.invalid("models isn't an array"))? {
      layers.extend(self.layers(child)?);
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

  fn transformation(&self, model: &Value) -> Result<Option<Transformation>> {
    model
      .get("transformation")
      .map(Transformation::deserialize)
      .transpose()
      .map_err(|error| self.invalid(format!("transformation: {error}")))
  }

  fn condition(&self, model: &Value) -> Result<bool> {
    match id_field(model, "property").as_deref() {
      Some("minecraft:has_component") => {
        let component = id_field(model, "component");
        Ok(component.is_some_and(|component| has_component(self.item, &component)))
      }

      Some("minecraft:component") => {
        let predicate = id_field(model, "predicate");
        Ok(predicate.as_deref() == Some("minecraft:custom_data") && self.has_custom_data(model)?)
      }

      Some("minecraft:broken") => {
        let uses = durability(&self.item.id);
        Ok(uses.is_some_and(|uses| self.item.damage.unwrap_or(0) >= uses - 1))
      }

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

  fn model(&self, id: &str) -> Result<ModelQuads> {
    Ok(bake_quads(self.stack, without_namespace(id))?)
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
