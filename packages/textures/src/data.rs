use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::pack::without_namespace;

const COLOR_CODE_LEN: usize = '§'.len_utf8() + 1;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MinecraftData {
  durability: HashMap<String, i32>,
  legacy_names: HashMap<String, String>,
}

static DATA: LazyLock<MinecraftData> = LazyLock::new(|| {
  serde_json::from_str(include_str!("../data/minecraft-data.json"))
    .expect("minecraft-data.json is valid")
});

pub(crate) fn durability(id: &str) -> Option<i32> {
  DATA.durability.get(without_namespace(id)).copied()
}

/// The § color code and English name of an item 1.8.9 names or colors differently.
pub(crate) fn legacy_name(id: &str) -> Option<(&'static str, &'static str)> {
  let name = DATA.legacy_names.get(without_namespace(id))?;
  Some(name.split_at(COLOR_CODE_LEN))
}
