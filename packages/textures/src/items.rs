//! Item model definitions (`items/*.json`) resolved into the layers an item draws.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use statsify_minecraft_models::{bake_quads, GuiLight, Version};

use crate::raster::{compose, Transform, Transformation};
use crate::snbt::{parse_compound, Snbt};
use crate::tint::TintSource;
use crate::{
  asset_path, max_damage, namespaced, without_namespace, Error, ItemStack, Layout, PackStack,
  Result,
};

// 1.8.9 turned every 3D item like a block in code, before its gui transform
const LEGACY_TURN: Transform = Transform {
  rotation: [30.0, 225.0, 0.0],
  translation: [0.0; 3],
  scale: [0.625; 3],
};

/// A model as an item draws it, without the parents and display contexts it came from.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Model {
  /// Whether the model draws `layers` flat instead of its quads.
  pub generated: bool,
  pub layers: Vec<String>,
  pub quads: Vec<ModelQuad>,
  pub gui: Option<Transform>,
  #[serde(with = "GuiLightName")]
  pub gui_light: GuiLight,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ModelQuad {
  pub texture: String,
  pub corners: [[f64; 3]; 4],
  pub uvs: [[f64; 2]; 4],
  pub tint_index: Option<i64>,
  pub shade: bool,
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
  /// The textures the layer draws: a flat item's layers, or its faces' textures once each.
  pub(crate) fn texture_ids(&self) -> Vec<&str> {
    if self.special.is_some() {
      return Vec::new();
    }

    let model = &self.model;

    if model.generated {
      return model.layers.iter().map(String::as_str).collect();
    }

    let mut ids: Vec<&str> = Vec::new();

    for quad in &model.quads {
      if !ids.contains(&quad.texture.as_str()) {
        ids.push(&quad.texture);
      }
    }

    ids
  }
}

#[derive(Serialize, Deserialize)]
pub(crate) struct Branches {
  pub component: String,
  pub on_true: Vec<Layer>,
  pub on_false: Vec<Layer>,
}

impl Branches {
  pub(crate) fn layers(&self, item: &ItemStack) -> &[Layer] {
    if has_component(item, &self.component) {
      &self.on_true
    } else {
      &self.on_false
    }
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

/// Both ways an item's definition can go when it starts with a `has_component` condition.
pub(crate) fn branches(stack: &PackStack, id: &str) -> Result<Option<Branches>> {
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
  if id_field(model, "type").as_deref() != Some("minecraft:condition")
    || id_field(model, "property").as_deref() != Some("minecraft:has_component")
  {
    return Ok(None);
  }

  let Some(component) = id_field(model, "component") else {
    return Ok(None);
  };

  let transformation = model.get("transformation");

  Ok(Some(Branches {
    component,
    on_true: resolver.layers(resolver.field(model, "on_true")?, transformation)?,
    on_false: resolver.layers(resolver.field(model, "on_false")?, transformation)?,
  }))
}

fn id_field(value: &Value, key: &str) -> Option<String> {
  value.get(key).and_then(Value::as_str).map(namespaced)
}

struct Resolver<'a> {
  stack: &'a PackStack,
  item: &'a ItemStack,
  /// The item model definition drawn.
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

    match kind.as_deref() {
      Some("minecraft:model") => {
        let tints = model
          .get("tints")
          .and_then(Value::as_array)
          .into_iter()
          .flatten()
          .map(|tint| TintSource::parse(tint).map_err(|reason| self.invalid(reason)))
          .collect::<Result<_>>()?;

        let id = self.item_model(self.string(model, "model")?);

        Ok(vec![Layer {
          model: self.model(&id)?,
          tints,
          special: None,
        }])
      }

      Some("minecraft:composite") => {
        let mut layers = Vec::new();

        for child in self.children(model, "models")? {
          layers.extend(self.layers(child, None)?);
        }

        Ok(layers)
      }

      // Shields keep their special model's transformation on the condition
      Some("minecraft:condition") => {
        let branch = if self.condition(model)? {
          "on_true"
        } else {
          "on_false"
        };

        let transformation = model.get("transformation").or(transformation);
        self.layers(self.field(model, branch)?, transformation)
      }

      // Hypixel's items have no other select property, so their selects take the fallback
      Some("minecraft:select") => {
        let property = id_field(model, "property");
        let value = (property.as_deref() == Some("minecraft:display_context")).then_some("gui");

        let matches = |case: &&Value| match case.get("when") {
          Some(Value::Array(values)) => values
            .iter()
            .any(|when| when.as_str() == Some(value.unwrap_or_default())),
          Some(when) => value.is_some_and(|value| when.as_str() == Some(value)),
          None => false,
        };

        let cases = model.get("cases").and_then(Value::as_array);
        let case = cases.into_iter().flatten().find(matches);
        let next = case
          .and_then(|case| case.get("model"))
          .or_else(|| model.get("fallback"))
          .ok_or_else(|| self.invalid(format!("it has no model for {property:?} {value:?}")))?;

        self.layers(next, None)
      }

      // Compasses, clocks and bows sit at their first frame
      Some("minecraft:range_dispatch") => {
        let entries = model.get("entries").and_then(Value::as_array);
        let entry = entries.into_iter().flatten().rev().find(|entry| {
          entry
            .get("threshold")
            .and_then(Value::as_f64)
            .is_some_and(|threshold| threshold <= 0.0)
        });

        let next = entry
          .and_then(|entry| entry.get("model"))
          .or_else(|| model.get("fallback"))
          .ok_or_else(|| self.invalid("it has no model for 0"))?;

        self.layers(next, None)
      }

      Some("minecraft:special") => {
        let special = self.field(model, "model")?;
        let text = |key: &str| special.get(key).and_then(Value::as_str).map(str::to_string);
        let transformation = model.get("transformation").or(transformation);

        Ok(vec![Layer {
          model: self.model(self.string(model, "base")?)?,
          tints: Vec::new(),
          special: Some(Special {
            kind: id_field(special, "type").unwrap_or_default(),
            variant: text("kind"),
            texture: text("texture"),
            color: text("color"),
            transformation: transformation
              .map(|value| self.transformation(value))
              .transpose()?
              .unwrap_or_default(),
          }),
        }])
      }

      Some("minecraft:empty" | "minecraft:bundle/selected_item") => Ok(Vec::new()),

      _ => Err(self.invalid(format!("unknown item model type {kind:?}"))),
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
        if id_field(model, "predicate").as_deref() != Some("minecraft:custom_data") {
          return Ok(false);
        }

        let snbt = model
          .get("value")
          .and_then(Value::as_str)
          .ok_or_else(|| self.invalid("a custom_data condition isn't SNBT"))?;

        let expected = parse_compound(snbt).map_err(|reason| self.invalid(reason))?;
        let data = item.custom_data.as_ref();

        Ok(expected.iter().all(|(key, expected)| {
          match (expected, data.and_then(|data| data.get(key))) {
            (Snbt::Number(expected), Some(Value::Number(actual))) => {
              actual.as_f64() == Some(*expected)
            }
            (Snbt::String(expected), Some(Value::String(actual))) => actual == expected,
            _ => false,
          }
        }))
      }

      Some("minecraft:broken") => Ok(max_damage(&item.id).is_some_and(|durability| {
        let damage = i64::from(item.damage.unwrap_or(0));
        !item.unbreakable.unwrap_or(false) && damage >= i64::from(durability) - 1
      })),

      _ => Ok(false),
    }
  }

  fn transformation(&self, value: &Value) -> Result<Transformation> {
    let defaults = Transformation::default();

    let floats = |key: &str, default: &[f64]| -> Result<Vec<f64>> {
      let Some(value) = value.get(key) else {
        return Ok(default.to_vec());
      };

      value
        .as_array()
        .filter(|values| values.len() == default.len())
        .and_then(|values| values.iter().map(Value::as_f64).collect())
        .ok_or_else(|| {
          self.invalid(format!(
            "transformation {key} isn't {} numbers",
            default.len()
          ))
        })
    };

    let quaternion = |key: &str, default: [f64; 4]| -> Result<[f64; 4]> {
      let values = floats(key, &default)?;
      Ok([values[0], values[1], values[2], values[3]])
    };

    let vector = |key: &str, default: [f64; 3]| -> Result<[f64; 3]> {
      let values = floats(key, &default)?;
      Ok([values[0], values[1], values[2]])
    };

    Ok(Transformation {
      left_rotation: quaternion("left_rotation", defaults.left_rotation)?,
      right_rotation: quaternion("right_rotation", defaults.right_rotation)?,
      scale: vector("scale", defaults.scale)?,
      translation: vector("translation", defaults.translation)?,
    })
  }

  fn model(&self, id: &str) -> Result<Model> {
    let quads = bake_quads(self.stack, without_namespace(id), Version::Modern)?;

    let legacy: Vec<bool> = quads
      .chain
      .iter()
      .map(|name| {
        let pack = self.stack.pack_of(&asset_path(name, "models", ".json"));
        pack.is_some_and(|pack| pack.layout() == Layout::Legacy)
      })
      .collect();

    let mut gui = quads.display.gui.map(Transform::from);

    let turned = match quads.gui_from {
      Some(index) => legacy[index],
      None => legacy.contains(&true),
    };

    if turned && !quads.generated {
      gui = Some(compose(&LEGACY_TURN, &gui.unwrap_or_default()));
    }

    let faces = quads.quads.into_iter().map(|quad| ModelQuad {
      texture: quad.texture,
      corners: quad.corners,
      uvs: quad.uvs,
      tint_index: quad.tint_index,
      shade: quad.shade,
    });

    Ok(Model {
      generated: quads.generated,
      layers: quads.layers,
      quads: faces.collect(),
      gui,
      gui_light: quads.gui_light,
    })
  }

  /// 1.8.9 drew block items through their own item model and its gui transform.
  fn item_model(&self, selected: &str) -> String {
    let selected = namespaced(selected);
    let block = selected
      .split_once(':')
      .is_some_and(|(_, path)| path.starts_with("block/"));

    if !block {
      return selected;
    }

    let id = namespaced(self.id);
    let (namespace, name) = id.split_once(':').unwrap_or(("minecraft", &id));
    let legacy = format!("{namespace}:item/{name}");
    let legacy_path = asset_path(&legacy, "models", ".json");
    let selected_path = asset_path(&selected, "models", ".json");

    let pack = self
      .stack
      .packs()
      .iter()
      .rev()
      .find(|pack| pack.has(&legacy_path) || pack.has(&selected_path));

    match pack {
      Some(pack) if pack.layout() == Layout::Legacy && pack.has(&legacy_path) => legacy,
      _ => selected,
    }
  }
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn reads_conditions_from_an_items_custom_data_and_wear() {
    let when = |property: &str, fields: Value| {
      let mut model = json!({ "type": "condition", "property": property });
      model
        .as_object_mut()
        .unwrap()
        .extend(fields.as_object().unwrap().clone());
      model
    };

    let mode = when(
      "component",
      json!({ "predicate": "custom_data", "value": "{mode:1}" }),
    );
    let broken = when("broken", json!({}));

    let definition = (
      "assets/minecraft/items/stone.json".to_string(),
      b"{}".to_vec(),
    );
    let pack = crate::Pack::from_files("test", vec![definition]).unwrap();
    let stack = PackStack::new(vec![pack]).unwrap();

    let check = |model: &Value, item: ItemStack| {
      let resolver = Resolver {
        stack: &stack,
        item: &item,
        id: &item.id,
      };
      resolver.condition(model).unwrap()
    };

    let data = |value: Value| Some(value.as_object().unwrap().clone());
    let dagger = |custom_data| ItemStack {
      id: "minecraft:golden_sword".to_string(),
      custom_data,
      ..ItemStack::default()
    };
    let rod = |damage: i32, unbreakable: bool| ItemStack {
      id: "minecraft:carrot_on_a_stick".to_string(),
      damage: Some(damage),
      unbreakable: Some(unbreakable),
      ..ItemStack::default()
    };

    assert!(!check(&mode, dagger(None)));
    assert!(check(
      &mode,
      dagger(data(json!({ "id": "DAGGER", "mode": 1 })))
    ));
    assert!(!check(&mode, dagger(data(json!({ "mode": 3 })))));
    assert!(!check(&broken, rod(23, false)));
    assert!(check(&broken, rod(24, false)));
    assert!(!check(&broken, rod(24, true)));
  }
}
