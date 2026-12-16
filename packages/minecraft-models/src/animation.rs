use serde_json::Value;

use crate::Version;

/// A texture's `.mcmeta` animation, in ticks.
#[derive(Clone, Debug, PartialEq)]
pub struct Animation {
  /// The frame size the modern rules read. 1.8 cuts square frames as wide as the image.
  pub width: Option<u32>,
  pub height: Option<u32>,
  pub interpolate: bool,
  pub frametime: u32,
  /// Index and ticks shown, or every frame in order when the animation lists none.
  pub frames: Option<Vec<(u32, u32)>>,
}

impl Animation {
  /// Reads a `.mcmeta`'s animation with one version's rules, or none when it has no animation.
  pub fn read(mcmeta: &Value, version: Version) -> Result<Option<Self>, String> {
    let Some(animation) = mcmeta.get("animation") else {
      return Ok(None);
    };

    if !animation.is_object() {
      return Err("animation is not an object".to_string());
    }

    let frametime = match animation.get("frametime") {
      None => 1,
      Some(value) => duration(value).ok_or("frametime is not a number from 1 to 2147483647")?,
    };

    let frames = match animation.get("frames") {
      None => None,
      Some(frames) => {
        let listed = frames.as_array().ok_or("frames is not an array")?;
        let mut frames = Vec::with_capacity(listed.len());

        for frame in listed {
          frames.push(match (version, frame) {
            (_, Value::Object(_)) => {
              let index = frame
                .get("index")
                .and_then(whole)
                .ok_or("frame index is missing or invalid")?;

              let time = match frame.get("time") {
                None => frametime,
                Some(time) => {
                  duration(time).ok_or("frame time is not a number from 1 to 2147483647")?
                }
              };

              (index, time)
            }
            // 1.8 skips a frame that isn't an object, number, string or bool
            (Version::Legacy, Value::Null | Value::Array(_)) => continue,
            _ => (
              whole(frame).ok_or("frame is negative or not a number")?,
              frametime,
            ),
          });
        }

        Some(frames)
      }
    };

    let size = |key: &str| match (version, animation.get(key)) {
      (Version::Legacy, _) | (Version::Modern, None) => Ok(None),
      (Version::Modern, Some(size)) => duration(size)
        .map(Some)
        .ok_or(format!("{key} is not a number from 1 to 2147483647")),
    };

    Ok(Some(Self {
      width: size("width")?,
      height: size("height")?,
      interpolate: animation.get("interpolate").and_then(Value::as_bool) == Some(true),
      frametime,
      frames,
    }))
  }
}

// Both versions drop the fraction from these numbers and read them as an i32
fn whole(value: &Value) -> Option<u32> {
  let number = value.as_f64()?.trunc();
  (0.0..=f64::from(i32::MAX))
    .contains(&number)
    .then_some(number as u32)
}

fn duration(value: &Value) -> Option<u32> {
  whole(value).filter(|ticks| *ticks > 0)
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn reads_animations_by_each_versions_rules() {
    let mcmeta = json!({ "animation": {
      "frametime": 2.5, "width": 8, "interpolate": true, "frames": [1, null, { "index": 0, "time": 3 }]
    } });

    assert_eq!(
      Animation::read(&mcmeta, Version::Legacy),
      Ok(Some(Animation {
        width: None,
        height: None,
        interpolate: true,
        frametime: 2,
        frames: Some(vec![(1, 2), (0, 3)]),
      }))
    );

    assert!(Animation::read(&mcmeta, Version::Modern).is_err());
    assert_eq!(
      Animation::read(&json!({ "animation": { "height": 4 } }), Version::Modern),
      Ok(Some(Animation {
        width: None,
        height: Some(4),
        interpolate: false,
        frametime: 1,
        frames: None,
      }))
    );

    for invalid in [
      json!({ "animation": { "frametime": 0.5 } }),
      json!({ "animation": { "frames": [-1] } }),
      json!({ "animation": { "frames": [{ "index": 0, "time": 2147483648_u64 }] } }),
      json!({ "animation": { "frames": [0, "1"] } }),
      json!({ "animation": [] }),
    ] {
      assert!(
        Animation::read(&invalid, Version::Legacy).is_err(),
        "{invalid}"
      );
    }

    assert_eq!(Animation::read(&json!({}), Version::Modern), Ok(None));
  }
}
