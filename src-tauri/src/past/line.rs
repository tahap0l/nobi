//! What one line of a transcript says, in words that are the same for every agent. Each agent has a small reader that
//! makes one of these of a line of its own (`claude.rs`, `codex.rs`, `gemini.rs`, `qwen.rs`).
//!
//! No maker promises how its lines look, and they change with every version. So a reader looks for what it knows, takes
//! whatever else stands there for nothing, and never fails.

use serde_json::Value;

use crate::redact::is_a_secrets_name;

/// Whose words they are. The user's own say best what a session was about, what a tool printed says it least.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Voice {
    User,
    /// What the session is called, by the user or by the agent.
    Title,
    Agent,
    Tool,
}

impl Voice {
    pub fn weight(self) -> f32 {
        match self {
            Self::User => 1.0,
            Self::Title => 0.8,
            Self::Agent => 0.6,
            Self::Tool => 0.25,
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct Said<'a> {
    pub voice: Voice,
    pub text: &'a str,
    /// When, as it stands there.
    pub at: Option<&'a str>,
}

/// A file that was changed, written anew or deleted.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Changed<'a> {
    pub file: &'a str,
    /// By which call, where that has a name.
    pub call: Option<&'a str>,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Line<'a> {
    pub said: Vec<Said<'a>>,
    /// The folder the session works in.
    pub folder: Option<&'a str>,
    /// Its number, where the file isn't called after it.
    pub session: Option<&'a str>,
    pub files: Vec<Changed<'a>>,
    /// Calls that came to nothing, or the files that they left as they were.
    pub undone: Vec<&'a str>,
    /// Another agent has started it: it is no session of the user's.
    pub helper: bool,
}

impl<'a> Line<'a> {
    pub fn says(&mut self, voice: Voice, text: &'a str, at: Option<&'a str>) {
        if !text.trim().is_empty() {
            self.said.push(Said { voice, text, at });
        }
    }

    /// Every text below `value`, as a tool was told it or has printed it.
    pub fn tool(&mut self, value: &'a Value, at: Option<&'a str>) {
        texts(value, &mut |text| self.says(Voice::Tool, text, at));
    }
}

pub fn text<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    value.get(key)?.as_str()
}

/// Every text below `value`, but for what stands under the name of a password or a key: by itself nothing would say any
/// more what it is.
pub fn texts<'a>(value: &'a Value, tell: &mut dyn FnMut(&'a str)) {
    match value {
        Value::String(text) if !is_a_picture(text) => tell(text),
        Value::Array(all) => all.iter().for_each(|one| texts(one, tell)),
        Value::Object(all) => {
            all.iter().filter(|(name, _)| !is_a_secrets_name(name)).for_each(|(_, one)| texts(one, tell));
        }
        _ => {}
    }
}

/// A picture in letters, or some other lump: thousands of them, and no gap.
fn is_a_picture(text: &str) -> bool {
    text.len() > 4_000 && !text.as_bytes()[..4_000].iter().any(|b| b.is_ascii_whitespace() || !b.is_ascii())
}

/// Files by what a patch says of them, as Codex writes one: "*** Update File: src/cart.ts".
pub fn patched(patch: &str) -> impl Iterator<Item = &str> {
    const SAYS: [&str; 4] = ["*** Update File: ", "*** Add File: ", "*** Delete File: ", "*** Move to: "];
    patch.lines().filter_map(|line| SAYS.iter().find_map(|says| line.strip_prefix(says))).map(str::trim)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn texts_are_found_wherever_they_lie_and_names_are_none() {
        let value = json!({"command": "ls", "more": [{"deep": {"text": "found"}}, 3, null, true], "": ""});
        let mut all = Vec::new();
        texts(&value, &mut |text| all.push(text));
        assert_eq!(all, ["ls", "found", ""]);
        let mut line = Line::default();
        line.tool(&value, None);
        assert_eq!(line.said.len(), 2, "an empty one says nothing");
    }

    #[test]
    fn a_password_is_not_even_looked_at() {
        let value =
            json!({"name": "login", "password": "hunter2", "headers": {"Authorization": "abc"}, "api_key": ["k"]});
        let mut all = Vec::new();
        texts(&value, &mut |text| all.push(text));
        assert_eq!(all, ["login"]);
    }

    #[test]
    fn a_picture_is_no_text() {
        let mut all = 0;
        texts(&json!(["iVBORw0KGgo".repeat(900), "a word ".repeat(900), "登录".repeat(900)]), &mut |_| all += 1);
        assert_eq!(all, 2);
    }

    #[test]
    fn a_patch_names_its_files() {
        let patch =
            "*** Begin Patch\n*** Update File: src/cart.js\n@@\n-a\n+*** Add File: no\n*** Add File: notes/new.md\n\
                     +# New\n*** Delete File: old.txt\n*** End Patch";
        assert_eq!(patched(patch).collect::<Vec<_>>(), ["src/cart.js", "notes/new.md", "old.txt"]);
    }
}
