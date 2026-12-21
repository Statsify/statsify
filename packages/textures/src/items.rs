use serde::Deserialize;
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

pub(crate) struct Model {
  pub generated: bool,
  pub textures: Vec<String>,
  pub quads: Vec<Quad>,
  pub gui: Option<Transform>,
  pub gui_light: GuiLight,
}

/// A model 26.3 draws in code.
pub(crate) struct Special {
  pub kind: String,
  /// A head's mob.
  pub variant: Option<String>,
  pub texture: Option<String>,
  pub color: Option<String>,
  pub transformation: Transformation,
}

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

/// The layers an item draws, bottom first.
pub(crate) fn resolve(stack: &PackStack, item: &ItemStack) -> Result<Vec<Layer>> {
  let resolver = Resolver {
    stack,
    item,
    id: item.item_model.as_deref().unwrap_or(&item.id),
  };

  let path = asset_path(&namespaced(resolver.id), "items", ".json");
  let definition = stack
    .json(&path)?
    .ok_or_else(|| Error::MissingDefinition(path.clone()))?;

  resolver.layers(resolver.field(&definition, "model")?, None)
}

fn id_field(value: &Value, key: &str) -> Option<String> {
  value.get(key).and_then(Value::as_str).map(namespaced)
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
      Some("minecraft:model") => {
        let tints = model
          .get("tints")
          .and_then(Value::as_array)
          .into_iter()
          .flatten()
          .map(|tint| TintSource::parse(tint).map_err(|reason| self.invalid(reason)))
          .collect::<Result<_>>()?;

        let id = self.item_model(self.string(model, "model")?);
        let mut layer = self.model(&id)?;

        if let Some(transformation) = self.transformation(transformation)? {
          transform_quads(&mut layer.quads, &transformation);
        }

        Ok(vec![Layer {
          model: layer,
          tints,
          special: None,
        }])
      }

      Some("minecraft:composite") => {
        let mut layers = Vec::new();

        for child in self.children(model, "models")? {
          layers.extend(self.layers(child, transformation)?);
        }

        Ok(layers)
      }

      Some("minecraft:condition") => {
        let branch = if self.condition(model)? {
          "on_true"
        } else {
          "on_false"
        };

        self.layers(self.field(model, branch)?, transformation)
      }

      // Hypixel's items set no select property but the display context
      Some("minecraft:select") => {
        let property = id_field(model, "property");
        let value = (property.as_deref() == Some("minecraft:display_context")).then_some("gui");

        let matches = |case: &&Value| match (value, case.get("when")) {
          (Some(value), Some(Value::Array(values))) => {
            values.iter().any(|when| when.as_str() == Some(value))
          }
          (Some(value), Some(when)) => when.as_str() == Some(value),
          _ => false,
        };

        let cases = model.get("cases").and_then(Value::as_array);
        let case = cases.into_iter().flatten().find(matches);
        let next = case
          .and_then(|case| case.get("model"))
          .or_else(|| model.get("fallback"))
          .ok_or_else(|| self.invalid(format!("it has no model for {property:?} {value:?}")))?;

        self.layers(next, transformation)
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

        self.layers(next, transformation)
      }

      Some("minecraft:special") => {
        let special = self.field(model, "model")?;
        let text = |key: &str| special.get(key).and_then(Value::as_str).map(str::to_string);

        Ok(vec![Layer {
          model: self.model(self.string(model, "base")?)?,
          tints: Vec::new(),
          special: Some(Special {
            kind: id_field(special, "type").unwrap_or_default(),
            variant: text("kind"),
            texture: text("texture"),
            color: text("color"),
            transformation: self.transformation(transformation)?.unwrap_or_default(),
          }),
        }])
      }

      Some("minecraft:empty" | "minecraft:bundle/selected_item") => Ok(Vec::new()),

      _ => Err(self.invalid(format!("unknown item model type {kind:?}"))),
    }
  }

  // 26.3 also takes a list of 16 matrix numbers here, which draws untransformed
  fn transformation(&self, value: Option<&Value>) -> Result<Option<Transformation>> {
    value
      .filter(|value| value.is_object())
      .map(Transformation::deserialize)
      .transpose()
      .map_err(|error| self.invalid(format!("transformation: {error}")))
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
        let component = id_field(model, "component");
        Ok(component.as_deref() == Some("minecraft:dyed_color") && item.color.is_some())
      }

      Some("minecraft:component") => {
        if id_field(model, "predicate").as_deref() != Some("minecraft:custom_data") {
          return Ok(false);
        }

        let snbt = model
          .get("value")
          .and_then(Value::as_str)
          .ok_or_else(|| self.invalid("a custom_data condition isn't SNBT"))?;

        let expected = parse_custom_data(snbt).ok_or_else(|| {
          self.invalid(format!("{snbt} isn't a list of whole numbers and booleans"))
        })?;
        let data = item.custom_data.as_ref();

        Ok(expected.iter().all(|&(key, expected)| {
          let actual = data.and_then(|data| data.get(key)?.as_f64());
          actual == Some(expected as f64)
        }))
      }

      Some("minecraft:broken") => Ok(max_damage(&item.id).is_some_and(|durability| {
        let damage = i64::from(item.damage.unwrap_or(0));
        !item.unbreakable.unwrap_or(false) && damage >= i64::from(durability) - 1
      })),

      _ => Ok(false),
    }
  }

  fn model(&self, id: &str) -> Result<Model> {
    let baked = bake_quads(self.stack, without_namespace(id), Version::Modern)?;

    let legacy = |name: &String| {
      let pack = self.stack.find_pack(&asset_path(name, "models", ".json"));
      pack.is_some_and(|pack| pack.layout() == Layout::Legacy)
    };

    let turned = match baked.gui_from {
      Some(index) => legacy(&baked.chain[index]),
      None => baked.chain.iter().any(legacy),
    };

    let mut gui = baked.display.gui.map(Transform::from);

    if turned && !baked.generated {
      gui = Some(compose(&LEGACY_TURN.into(), &gui.unwrap_or_default()));
    }

    // A generated model has only layers and an element model only quads
    let mut textures = baked.layers;
    let mut quads = Vec::with_capacity(baked.quads.len());

    for quad in baked.quads {
      let texture = match textures.iter().position(|id| *id == quad.texture) {
        Some(index) => index,
        None => {
          textures.push(quad.texture);
          textures.len() - 1
        }
      };

      quads.push(Quad {
        corners: quad.corners,
        uvs: quad.uvs,
        texture,
        tint: quad
          .tint_index
          .and_then(|index| usize::try_from(index).ok()),
        shade: quad.shade,
      });
    }

    Ok(Model {
      generated: baked.generated,
      textures,
      quads,
      gui,
      gui_light: baked.gui_light,
    })
  }

  /// 1.8.9 drew block items through their own item model and its gui transform.
  fn item_model(&self, selected: &str) -> String {
    let selected = namespaced(selected);

    if !split_id(&selected).1.starts_with("block/") {
      return selected;
    }

    let (namespace, name) = split_id(self.id);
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
