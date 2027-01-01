//! Where a call says that there is a picture: a screenshot that a browser's tool saved, a chart that a script wrote.
//!
//! A result is read here and goes no further (`result.rs`). Of it only names go on, those that end as a picture's file
//! does, and only of a call that may have made one: a command, or a tool of somebody's server. Whether there is such a
//! file, and whether this turn wrote it, the app looks (`made.rs` there); what is in it nobody has said.

use serde_json::Value;

/// So many of one call, and no longer.
const MOST: usize = 8;
const LONGEST: usize = 1_000;
/// So many endings are looked at: the agent waits meanwhile, and a file without line ends may be full of them.
const LOOKED_AT: usize = 200;
const ENDINGS: [&str; 5] = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
/// What a file is to hold, or had: whatever is named in there is a word of its text.
const TEXTS: [&str; 6] = ["content", "new_string", "old_string", "edits", "patch", "new_source"];

type Fields = serde_json::Map<String, Value>;

#[derive(Default)]
struct Found {
    names: Vec<String>,
    looked_at: usize,
}

impl Found {
    fn is_enough(&self) -> bool {
        self.names.len() >= MOST || self.looked_at >= LOOKED_AT
    }
}

/// The pictures that the event `map` names, in its call and in the `result` of that.
pub fn named(map: &Fields, result: &str) -> Vec<String> {
    let input = &map.get("tool_input").unwrap_or(&Value::Null);
    let tool = map.get("tool_name").and_then(Value::as_str).unwrap_or_default().to_lowercase();
    let mut all = Found::default();
    asked(input, &mut all);
    let runs = input["command"].is_string() || input["command"].is_array();
    if runs || tool.starts_with("mcp") || tool.contains("screenshot") {
        result.lines().for_each(|line| paths(line, &mut all));
    }
    all.names
}

fn asked(value: &Value, all: &mut Found) {
    match value {
        Value::String(text) => text.lines().for_each(|line| paths(line, all)),
        Value::Array(items) => items.iter().for_each(|item| asked(item, all)),
        Value::Object(fields) => {
            fields.iter().filter(|(name, _)| !TEXTS.contains(&name.as_str())).for_each(|(_, field)| asked(field, all));
        }
        _ => {}
    }
}

/// The names of pictures in a line, as they stand there.
fn paths(line: &str, all: &mut Found) {
    let small = line.to_ascii_lowercase();
    let mut from = 0;
    while let Some(dot) = small[from..].find('.').map(|at| from + at).filter(|_| !all.is_enough()) {
        from = dot + 1;
        let Some(ending) = ENDINGS.iter().find(|ending| small[dot..].starts_with(*ending)) else { continue };
        let end = dot + ending.len();
        all.looked_at += 1;
        if small[end..].starts_with(|c: char| c.is_alphanumeric() || matches!(c, '_' | '-')) {
            continue;
        }
        // No further back than a name is long: a line may be a whole file.
        let first = (end.saturating_sub(LONGEST)..end).find(|at| line.is_char_boundary(*at)).unwrap_or(end);
        let before = &line[first..end];
        let breaks = |c: char| c.is_whitespace() || "\"'`()[]{}<>|;,=“”‘’«»「」".contains(c);
        let word = before.rfind(breaks).map_or(0, |at| at + before[at..].chars().next().map_or(1, char::len_utf8));
        // In quotation marks, or from the top of a drive, a name may have spaces in it.
        let quoted =
            line[end..].chars().next().filter(|c| "\"'`".contains(*c)).and_then(|c| before.rfind(c)).map(|at| at + 1);
        let whole = top(before);
        for start in [quoted, Some(word), whole].into_iter().flatten() {
            keep(&before[start..], all);
        }
    }
}

/// Where the last path from the top of a drive begins: `/`, `C:\` or `~/`, behind a space or at the line's beginning.
fn top(line: &str) -> Option<usize> {
    let begins = |at: &usize| match line[*at..].as_bytes() {
        [b'/', ..] | [b'~', b'/', ..] => true,
        [drive, b':', b'\\' | b'/', ..] => drive.is_ascii_alphabetic(),
        _ => false,
    };
    let starts = line.char_indices().filter(|(at, _)| line[..*at].chars().next_back().is_none_or(char::is_whitespace));
    starts.map(|(at, _)| at).filter(begins).next_back()
}

fn keep(path: &str, all: &mut Found) {
    let path = path.strip_prefix("file://").unwrap_or(path);
    let fits = path.len() <= LONGEST && !path.contains("://") && !path.chars().any(char::is_control);
    // No more than its ending is no name.
    let is_named = !path.starts_with('.') || path.contains('/');
    if fits && is_named && !all.is_enough() && !all.names.iter().any(|known| known == path) {
        all.names.push(path.to_string());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn of(event: Value, result: &str) -> Vec<String> {
        named(event.as_object().unwrap(), result)
    }

    #[test]
    fn a_screenshot_is_named_by_whoever_saved_it() {
        // Playwright's server, and the one for Chrome's own tools.
        let playwright =
            json!({ "tool_name": "mcp__playwright__browser_take_screenshot", "tool_input": { "type": "png" } });
        let said = "### Result\n- [Screenshot of viewport](./page-2027-01-01T10-00-00-000Z.png)\n### Ran Playwright code\n```js\nawait page.screenshot({ path: './page-2027-01-01T10-00-00-000Z.png' });";
        assert_eq!(of(playwright, said), ["./page-2027-01-01T10-00-00-000Z.png"]);
        let chrome = json!({ "tool_name": "mcp__chrome-devtools__take_screenshot", "tool_input": { "filePath": "/tmp/after fix.png" } });
        assert_eq!(of(chrome, "Saved screenshot to /tmp/after fix.png."), ["fix.png", "/tmp/after fix.png"]);
        let other =
            json!({ "tool_name": "playwright-browser_take_screenshot", "tool_input": { "filename": "home.jpeg" } });
        assert_eq!(of(other, "data:image/png;base64,AAAA"), ["home.jpeg"]);
    }

    #[test]
    fn a_command_names_what_it_writes() {
        let run =
            |command: &str, out: &str| of(json!({ "tool_name": "Bash", "tool_input": { "command": command } }), out);
        assert_eq!(run("chrome --headless --screenshot=/tmp/shot.png http://localhost:3000", ""), ["/tmp/shot.png"]);
        assert_eq!(
            run("python plot.py", "wrote \"out/sales chart.PNG\" (40 KB)"),
            ["out/sales chart.PNG", "chart.PNG"]
        );
        assert_eq!(run("cp a.png b.webp", ""), ["a.png", "b.webp"]);
        assert_eq!(run("type x", "Saved C:\\Users\\a b\\x.gif"), ["b\\x.gif", "C:\\Users\\a b\\x.gif"]);
        // No address, no other kind, and nothing that only looks like an ending.
        assert!(run("curl -O https://example.test/logo.png", "x.svg y.pngx z.png_old .png").is_empty());
        let many: String = (0..40).map(|n| format!("p{n}.png ")).collect();
        assert_eq!(run("ls", &many).len(), MOST);
    }

    #[test]
    fn what_an_agent_only_reads_says_nothing_of_a_picture() {
        let read = json!({ "tool_name": "Read", "tool_input": { "file_path": "/w/README.md" } });
        assert!(of(read, "![Logo](docs/logo.png)").is_empty());
        let wrote = json!({ "tool_name": "Write", "tool_input": { "file_path": "/w/index.html", "content": "<img src='a.png'>" } });
        assert!(of(wrote, "").is_empty());
        // One that it looks at itself is there.
        let looked = json!({ "tool_name": "Read", "tool_input": { "file_path": "/tmp/shot.png" } });
        assert_eq!(of(looked, ""), ["/tmp/shot.png"]);
    }

    /// An agent waits for the relay, and a file without line ends is one line.
    #[test]
    fn a_long_line_full_of_pictures_takes_no_time() {
        let line = "https://a.test/x.png,".repeat(25_000);
        let begun = std::time::Instant::now();
        let mut all = Found::default();
        paths(&line, &mut all);
        assert!(all.names.is_empty() && begun.elapsed().as_millis() < 1_000, "{:?}", begun.elapsed());
    }

    /// The relay ends where something in it does, and its agent hears of a hook that failed.
    #[test]
    fn a_line_in_any_writing_is_gone_through() {
        let of = |line: &str| {
            let mut all = Found::default();
            paths(line, &mut all);
            all.names
        };
        assert_eq!(of("Değişti: /tmp/çıktı.png"), ["/tmp/çıktı.png"]);
        assert_eq!(of("ekran görüntüsü “önce.jpg”"), ["önce.jpg"]);
        assert_eq!(of("截图 D:/图/一.webp 好"), ["D:/图/一.webp"]);
        // Any of these beside any other.
        let pieces =
            ["a", "ab", "é", "ğ", "图", "😀", "\u{202e}", ":", "/", "\\", "~", " ", "\"", ".png", ".jpeg", "."];
        for n in 0..pieces.len().pow(4) {
            let line: String = (0..4).map(|at| pieces[n / pieces.len().pow(at) % pieces.len()]).collect();
            for name in of(&line) {
                assert!(name.ends_with("png") || name.ends_with("jpeg"), "{line}: {name}");
            }
        }
    }
}
