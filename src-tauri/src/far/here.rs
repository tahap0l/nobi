//! A session or a folder of this computer, by what it is called.
//!
//! Much of Nobi goes from a session to what it stands for: its folder is looked into, its windows come to the front, its
//! changes are taken back, what it left running is ended. A session on another machine (`machine.rs`) has none of that
//! here, and its folder may be called like one of this computer's. So whatever touches this computer for a session asks
//! for a `Here`, and there is no way to one with another machine's name: not from the door the agents here come through,
//! and not from a page. Whoever builds the next such thing is reminded by a test (`contract.rs`).

use std::ffi::OsStr;
use std::ops::Deref;
use std::path::Path;

use serde::{Deserialize, Deserializer, Serialize};

use super::machine::is_far;

#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize)]
pub struct Here(String);

impl Here {
    /// None for what lies on another machine, or runs there.
    pub fn named(text: impl Into<String>) -> Option<Self> {
        let text = text.into();
        (!is_far(&text)).then_some(Self(text))
    }
}

impl Deref for Here {
    type Target = str;

    fn deref(&self) -> &str {
        &self.0
    }
}

impl AsRef<Path> for Here {
    fn as_ref(&self) -> &Path {
        Path::new(&self.0)
    }
}

impl AsRef<OsStr> for Here {
    fn as_ref(&self) -> &OsStr {
        OsStr::new(&self.0)
    }
}

impl std::fmt::Display for Here {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl PartialEq<Here> for String {
    fn eq(&self, other: &Here) -> bool {
        *self == other.0
    }
}

impl From<&Here> for String {
    fn from(here: &Here) -> Self {
        here.0.clone()
    }
}

impl From<Here> for String {
    fn from(here: Here) -> Self {
        here.0
    }
}

/// From a page, which has every session in front of it, those of other machines, too.
impl<'de> Deserialize<'de> for Here {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        Self::named(String::deserialize(from)?).ok_or_else(|| serde::de::Error::custom("that is on another machine"))
    }
}

/// In a test somebody says so.
#[cfg(test)]
impl From<&str> for Here {
    fn from(text: &str) -> Self {
        Self::named(text).expect("one of this computer")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_of_another_machine_s_gets_one() {
        for text in ["ssh://prod#s-1", "ssh://prod/home/ada/shop", "docker://web/w", " SSH://prod/x"] {
            assert_eq!(Here::named(text), None, "{text:?}");
            assert!(serde_json::from_value::<Here>(text.into()).is_err(), "{text:?}");
        }
        for text in ["s-1", "/home/ada/shop", r"C:\shop", "", "aider:/w/shop"] {
            assert_eq!(Here::named(text).as_deref(), Some(text));
            assert_eq!(&*serde_json::from_value::<Here>(text.into()).unwrap(), text);
        }
    }
}
