use serde::{Deserialize, Deserializer};

/// A texture's `.mcmeta` animation, in ticks.
#[derive(Deserialize)]
#[serde(default)]
pub struct Animation {
  #[serde(deserialize_with = "whole")]
  frametime: u32,
  frames: Option<Vec<Frame>>,
}

impl Default for Animation {
  fn default() -> Self {
    Self {
      frametime: 1,
      frames: None,
    }
  }
}

// The game drops the half tick from the 1.5 some of Hypixel's packs give
fn whole<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u32, D::Error> {
  f64::deserialize(deserializer).map(|ticks| ticks as u32)
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Frame {
  Index(u32),
  Timed { index: u32, time: Option<u32> },
}

impl Animation {
  /// Each frame shown and its ticks: the ones the animation lists, or all `count` in order.
  pub fn frames(&self, count: u32) -> Vec<(u32, u32)> {
    let Some(frames) = &self.frames else {
      return (0..count).map(|index| (index, self.frametime)).collect();
    };

    frames
      .iter()
      .map(|frame| match *frame {
        Frame::Index(index) => (index, self.frametime),
        Frame::Timed { index, time } => (index, time.unwrap_or(self.frametime)),
      })
      .collect()
  }
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn lists_frames_with_their_own_times_or_every_frame_in_order() {
    let listed =
      json!({ "frametime": 2.5, "frames": [1, { "index": 0, "time": 3 }, { "index": 2 }] });
    let listed = Animation::deserialize(listed).unwrap();
    assert_eq!(listed.frames(4), vec![(1, 2), (0, 3), (2, 2)]);

    let unlisted = Animation::deserialize(json!({})).unwrap();
    assert_eq!(unlisted.frames(3), vec![(0, 1), (1, 1), (2, 1)]);
  }
}
