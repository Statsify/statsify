//! Reads the SNBT compounds item model definitions match `custom_data` against.

#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Snbt {
  Number(f64),
  String(String),
}

/// Parses a compound of numbers, booleans and strings, such as `{mode:1, "a key":"b,c"}`. SNBT
/// stores booleans as the bytes 1 and 0, and nested compounds and lists aren't supported.
pub(crate) fn parse_compound(text: &str) -> Result<Vec<(String, Snbt)>, String> {
  let mut reader = Reader {
    text: text.as_bytes(),
    at: 0,
  };
  let mut entries = Vec::new();

  reader.expect(b'{')?;

  while reader.peek() != Some(b'}') {
    let key = match reader.peek() {
      Some(b'"' | b'\'') => reader.quoted()?,
      _ => reader.word()?,
    };

    reader.expect(b':')?;

    let value = match reader.peek() {
      Some(b'"' | b'\'') => Snbt::String(reader.quoted()?),
      Some(b'{' | b'[') => return Err(format!("{key} holds a nested value")),
      _ => plain(reader.word()?),
    };

    entries.push((key, value));

    if reader.peek() == Some(b',') {
      reader.at += 1;
    } else if reader.peek() != Some(b'}') {
      return Err(format!("expected , or }} at {}", reader.at));
    }
  }

  reader.at += 1;

  match reader.peek() {
    None => Ok(entries),
    Some(_) => Err(format!("unexpected text at {}", reader.at)),
  }
}

fn plain(word: String) -> Snbt {
  match word.as_str() {
    "true" => return Snbt::Number(1.0),
    "false" => return Snbt::Number(0.0),
    _ => {}
  }

  // A number can end in its type: byte, short, long, float or double
  let digits = word
    .strip_suffix(['b', 'B', 's', 'S', 'l', 'L', 'f', 'F', 'd', 'D'])
    .unwrap_or(&word);

  let numeric = digits.bytes().any(|byte| byte.is_ascii_digit())
    && digits
      .bytes()
      .all(|byte| byte.is_ascii_digit() || b"+-.eE".contains(&byte));

  match digits.parse() {
    Ok(number) if numeric => Snbt::Number(number),
    _ => Snbt::String(word),
  }
}

struct Reader<'a> {
  text: &'a [u8],
  at: usize,
}

impl Reader<'_> {
  fn peek(&mut self) -> Option<u8> {
    while self.text.get(self.at).is_some_and(u8::is_ascii_whitespace) {
      self.at += 1;
    }

    self.text.get(self.at).copied()
  }

  fn expect(&mut self, byte: u8) -> Result<(), String> {
    if self.peek() != Some(byte) {
      return Err(format!("expected {} at {}", byte as char, self.at));
    }

    self.at += 1;
    Ok(())
  }

  fn word(&mut self) -> Result<String, String> {
    self.peek();
    let start = self.at;

    while self
      .text
      .get(self.at)
      .is_some_and(|byte| byte.is_ascii_alphanumeric() || b"_-.+".contains(byte))
    {
      self.at += 1;
    }

    if start == self.at {
      return Err(format!("expected a value at {start}"));
    }

    Ok(String::from_utf8_lossy(&self.text[start..self.at]).into_owned())
  }

  fn quoted(&mut self) -> Result<String, String> {
    let quote = self.text[self.at];
    let mut out = Vec::new();
    self.at += 1;

    loop {
      match self.text.get(self.at) {
        None => return Err("a string is never closed".to_string()),
        Some(b'\\') => {
          let escaped = self
            .text
            .get(self.at + 1)
            .ok_or("a string is never closed")?;
          out.push(*escaped);
          self.at += 2;
        }
        Some(&byte) if byte == quote => {
          self.at += 1;
          return Ok(String::from_utf8_lossy(&out).into_owned());
        }
        Some(&byte) => {
          out.push(byte);
          self.at += 1;
        }
      }
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  fn parsed(text: &str) -> Vec<(String, Snbt)> {
    parse_compound(text).unwrap()
  }

  #[test]
  fn reads_compounds_of_plain_values() {
    let number = |key: &str, value: f64| (key.to_string(), Snbt::Number(value));

    assert_eq!(parsed("{ }"), []);
    assert_eq!(parsed("{active:true, }"), [number("active", 1.0)]);
    assert_eq!(
      parsed("{td_attune_mode:1}"),
      [number("td_attune_mode", 1.0)]
    );
    assert_eq!(
      parsed(r#"{ active:true, "a key":"b,c", level:2.5f, tier:-3b, id:DAGGER }"#),
      [
        number("active", 1.0),
        ("a key".to_string(), Snbt::String("b,c".to_string())),
        number("level", 2.5),
        number("tier", -3.0),
        ("id".to_string(), Snbt::String("DAGGER".to_string())),
      ]
    );

    for invalid in [
      "{nested:{a:1}}",
      "{list:[1]}",
      "td_attune_mode:1",
      "{a:1} 2",
      "{a:1",
    ] {
      assert!(parse_compound(invalid).is_err(), "{invalid}");
    }
  }
}
