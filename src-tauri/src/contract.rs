//! The contract between the app and its pages, read from both sides' sources
//! at test time: each command a page calls (its name, the argument keys it
//! sends, the window it is called from) and each value both sides keep a copy
//! of. A rename on one side fails here, not as a refused call or a silent
//! `null` in the app.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use regex::Regex;
use serde_json::{Map, Value};

use crate::settings::{self, Settings};

// ── Reading the sources ─────────────────────────────────────────────────────

/// The repository: the pages are in `src/`, the relay in `hook/`.
fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().expect("src-tauri is in the repository").to_path_buf()
}

/// A file of the repository, by its path from the root.
fn read(path: &str) -> String {
    let file = repo().join(path);
    std::fs::read_to_string(&file).unwrap_or_else(|e| panic!("{}: {e}", file.display())).replace("\r\n", "\n")
}

/// `path` from the repository's root, with forward slashes.
fn rel(path: &Path) -> String {
    let root = repo().canonicalize().expect("the repository is there");
    let path = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    path.strip_prefix(&root).unwrap_or(&path).to_string_lossy().replace('\\', "/")
}

/// Every file under `dir` (from the root) whose name ends in `ext`.
fn files(dir: &str, ext: &str) -> Vec<String> {
    let (mut out, mut todo) = (Vec::new(), vec![repo().join(dir)]);
    while let Some(d) = todo.pop() {
        for entry in std::fs::read_dir(&d).unwrap_or_else(|e| panic!("{}: {e}", d.display())) {
            let path = entry.expect("a directory entry").path();
            if path.is_dir() {
                todo.push(path);
            } else if path.to_string_lossy().ends_with(ext) {
                out.push(rel(&path));
            }
        }
    }
    out.sort();
    out
}

/// A module's lines without its comments: whole comment lines go, and so
/// does a ` // ` comment at the end of a line.
fn code_lines(src: &str) -> impl Iterator<Item = &str> {
    src.lines()
        .filter(|l| {
            let t = l.trim_start();
            !(t.starts_with("//") || t.starts_with("/*") || t.starts_with('*'))
        })
        .map(|l| l.split(" // ").next().unwrap_or(l))
}

/// The characters of TypeScript `text` outside its strings, each with its
/// offset and how deep in brackets it is (a bracket sits outside its pair).
fn code_chars(text: &str) -> Vec<(usize, char, usize)> {
    let (mut out, mut depth, mut quote, mut escaped) = (Vec::new(), 0usize, None, false);
    for (at, c) in text.char_indices() {
        if let Some(q) = quote {
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == q {
                quote = None;
            }
            continue;
        }
        match c {
            '"' | '\'' | '`' => quote = Some(c),
            '(' | '[' | '{' => {
                out.push((at, c, depth));
                depth += 1;
            }
            ')' | ']' | '}' => {
                depth = depth.saturating_sub(1);
                out.push((at, c, depth));
            }
            _ => out.push((at, c, depth)),
        }
    }
    out
}

/// TypeScript `text` cut at its commas outside brackets and strings.
fn split_ts(text: &str) -> Vec<&str> {
    let (mut parts, mut start) = (Vec::new(), 0);
    for (at, c, depth) in code_chars(text) {
        if c == ',' && depth == 0 {
            parts.push(&text[start..at]);
            start = at + 1;
        }
    }
    parts.push(&text[start..]);
    parts
}

// ── The commands Rust offers ────────────────────────────────────────────────

/// One argument of a command, as a page sends it.
#[derive(Debug)]
struct Arg {
    /// The parameter's name in camelCase: the key Tauri reads it from.
    key: String,
    /// An `Option` may be left out.
    optional: bool,
}

/// `snake_case` → `camelCase`, as Tauri names a command's arguments.
fn camel(name: &str) -> String {
    let (mut out, mut up) = (String::new(), false);
    for c in name.chars() {
        if c == '_' {
            up = !out.is_empty();
        } else if up {
            out.extend(c.to_uppercase());
            up = false;
        } else {
            out.push(c);
        }
    }
    out
}

/// A Rust parameter list cut at its commas outside brackets.
fn split_rust(text: &str) -> Vec<&str> {
    let (mut parts, mut start, mut depth) = (Vec::new(), 0, 0i32);
    for (at, c) in text.char_indices() {
        match c {
            '<' | '(' | '[' => depth += 1,
            '>' | ')' | ']' => depth -= 1,
            ',' if depth == 0 => {
                parts.push(&text[start..at]);
                start = at + 1;
            }
            _ => {}
        }
    }
    parts.push(&text[start..]);
    parts
}

/// Every `#[tauri::command]` function in the crate, with the arguments a page
/// sends it: not the ones Tauri fills in (the app, its state, the window).
fn rust_commands() -> BTreeMap<String, Vec<Arg>> {
    let head = Regex::new(
        r"(?m)^#\[tauri::command(?:\(async\))?\]\n(?:#\[[^\n]*\]\n)*(?:pub(?:\([a-z]+\))? )?(?:async )?fn (\w+)(?:<[^>]*>)?\(",
    )
    .unwrap();
    let mut out = BTreeMap::new();
    for path in files("src-tauri/src", ".rs") {
        let src = read(&path);
        let written = src.lines().filter(|l| l.starts_with("#[tauri::command")).count();
        let mut found = 0;
        for c in head.captures_iter(&src) {
            found += 1;
            let open = c.get(0).unwrap().end();
            let mut depth = 1;
            let close = open
                + src[open..]
                    .find(|ch| {
                        depth += match ch {
                            '(' => 1,
                            ')' => -1,
                            _ => 0,
                        };
                        depth == 0
                    })
                    .expect("the parameter list closes");
            let args = split_rust(&src[open..close])
                .into_iter()
                .filter_map(|param| {
                    let (name, ty) = param.split_once(':')?;
                    let (name, ty) = (name.trim().trim_start_matches("mut "), ty.trim().trim_start_matches("tauri::"));
                    let filled_in =
                        ["AppHandle", "State<", "Window", "WebviewWindow", "Webview"].iter().any(|t| ty.starts_with(t));
                    (!filled_in).then(|| Arg { key: camel(name), optional: ty.starts_with("Option<") })
                })
                .collect();
            assert!(out.insert(c[1].to_string(), args).is_none(), "{path}: a second command named {}", &c[1]);
        }
        assert_eq!(found, written, "{path}: a #[tauri::command] written in a way this test does not read");
    }
    out
}

/// The commands that run on the main thread. The windows, the tray and the
/// menus all hang on it, so nothing here may read or write a file, start a
/// program, or wait for anything: they change what is in memory, or the
/// windows themselves. (Preferences are written by `keeper`, the log by a thread
/// of its own.)
const ON_THE_MAIN_THREAD: &[&str] = &[
    // What waits for an answer, and the answers.
    "approval_ack",
    "approval_allow_low",
    "approval_decision",
    "approval_decline",
    "approval_pending",
    "approval_respond",
    "approval_shown",
    "alive",
    // Small preferences, and facts already in memory.
    "hotkeys_status",
    "island_paused",
    "log_line",
    "session_grants",
    "session_grant_take_back",
    "set_assistant_target",
    "set_dnd",
    "set_focus_minutes",
    "set_island_card",
    "update_state",
    "watch_pause",
    "watch_paused",
    "weather_keep",
    // The windows, and the mascot's.
    "buddy_away",
    "buddy_cursor",
    "buddy_do",
    "buddy_dropped",
    "buddy_gone",
    "buddy_halt",
    "buddy_let_go",
    "buddy_menu",
    "buddy_open_island",
    "buddy_ready",
    "buddy_reset_position",
    "buddy_resize_by",
    "buddy_shape",
    "buddy_stroll",
    "buddy_tell",
    "buddy_travel",
    "close_settings_window",
    "island_back",
    "island_drawn",
    "island_goes",
    "island_keyboard",
    "island_let_go",
    "open_settings_window",
    "page_scale",
    "quit_app",
    "reposition",
    "set_collapsed",
    "set_island_rect",
    "settings_visible",
    "show_island",
    "talk_close",
    "talk_fit",
    "talk_toggle",
    "talk_type",
    "try_mascot_size",
    "window_beside",
    "window_parts",
];

/// A new command runs beside the main thread (`#[tauri::command(async)]`, or an
/// `async fn`) unless it is named above, by somebody who made sure of it.
#[test]
fn nothing_that_may_take_a_while_runs_on_the_main_thread() {
    let on_it = Regex::new(r"(?m)^#\[tauri::command\]\n(?:#\[[^\n]*\]\n)*(?:pub(?:\([a-z]+\))? )?fn (\w+)").unwrap();
    let mut found: Vec<String> = files("src-tauri/src", ".rs")
        .iter()
        .flat_map(|path| on_it.captures_iter(&read(path)).map(|c| c[1].to_string()).collect::<Vec<_>>())
        .collect();
    let mut named: Vec<String> = ON_THE_MAIN_THREAD.iter().map(|name| name.to_string()).collect();
    found.sort();
    named.sort();
    assert_eq!(found, named);
}

/// Commands that take a session or a folder, whosever it may be. Every other asks for one of this computer (`far::Here`):
/// a page has sessions of other machines in front of it, too, and their folders may be called like one from here.
const WHOSEVER: &[&str] = &[
    // What the agent hears with its next hook, and what goes before the user's eyes.
    "session_show",
    "session_stop",
    "session_tell",
    "session_untell",
    // How its turn ended, for the phone.
    "phone_done",
    // A trial in the settings: nobody looks there.
    "rules_test",
];

/// A new command says whose session or folder it takes.
#[test]
fn what_touches_this_computer_for_a_session_takes_no_other_machine_s() {
    let head = Regex::new(r"(?ms)^#\[tauri::command(?:\(async\))?\]\n(?:#\[[^\n]*\]\n)*(?:pub(?:\([a-z]+\))? )?(?:async )?fn (\w+)(?:<[^>]*>)?\((.*?)\)(?: ->[^{]*)? \{$").unwrap();
    let names =
        Regex::new(r"(?m)\b(?:session|cwd|folder|root|project|tree|path): (?:Option<|Vec<)?((?:\w+::)*\w+)\b").unwrap();
    let (mut loose, mut asked) = (BTreeSet::new(), 0);
    for path in files("src-tauri/src", ".rs") {
        for command in head.captures_iter(&read(&path)) {
            for taken in names.captures_iter(&command[2]) {
                if taken[1].ends_with("Here") {
                    asked += 1;
                } else {
                    loose.insert(command[1].to_string());
                }
            }
        }
    }
    assert_eq!(loose, WHOSEVER.iter().map(|name| name.to_string()).collect(), "say whose it is: `far::Here`");
    assert!(asked > 50, "only {asked} were found: this test reads commands no more");
}

/// How what may take a while is called. The parsed history is locked for as long as somebody reads the files.
const TAKES_A_WHILE: [&str; 9] = [
    "audit::Log>",
    "std::fs::",
    "Command::new",
    ".recv()",
    ".join()",
    "sleep(",
    "block_on(",
    ".blocking_",
    "has_its_turn",
];

/// The commands named above don't call any of it themselves.
#[test]
fn what_runs_on_the_main_thread_waits_for_nothing() {
    let sources: Vec<String> = files("src-tauri/src", ".rs").iter().map(|path| read(path)).collect();
    for name in ON_THE_MAIN_THREAD {
        // Another module may have a function of that name: the command is the one that says so.
        let command =
            format!(r"(?ms)^#\[tauri::command\]\n(?:#\[[^\n]*\]\n)*(?:pub(?:\([a-z]+\))? )?fn {name}\((.*?)\n\}}$");
        let command = Regex::new(&command).unwrap();
        let body = sources.iter().find_map(|source| command.captures(source)).unwrap_or_else(|| panic!("no {name}"));
        let body = body.get(1).map_or("", |body| body.as_str());
        let slow: Vec<&str> =
            TAKES_A_WHILE.into_iter().filter(|call| code_lines(body).any(|line| line.contains(call))).collect();
        assert!(slow.is_empty(), "{name} runs on the main thread and calls {slow:?}");
    }
}

/// A dialog stands open for as long as the user likes. Waited for on one of the runtime's threads, of which there are
/// as many as the computer has cores, it leaves no one for the agents on a small one.
#[test]
fn no_thread_waits_for_a_dialog() {
    let waits = Regex::new(r"\.blocking_(?:pick|save|show)").unwrap();
    for path in files("src-tauri/src", ".rs") {
        let source = read(&path);
        let found: Vec<&str> = code_lines(&source).filter(|line| waits.is_match(line)).collect();
        assert!(found.is_empty(), "{path}: {found:?}");
    }
}

// ── The functions the pages call them through ───────────────────────────────

/// One function of a wrapper object: the command it invokes and the argument
/// keys it can send (one set per object literal it may pass), or the `Bridge`
/// function it hands the call to.
#[derive(Debug)]
enum Wrapper {
    Invokes { command: String, sends: Vec<BTreeSet<String>> },
    Hands(String),
}

/// The wrapper objects: the file, the line that opens the object, and the
/// name the functions go by here. The settings window's `api` is `Bridge`
/// with `settingsCommands` over it.
const WRAPPERS: [(&str, &str, &str); 3] = [
    ("src/core/bridge.ts", "export const Bridge = {", "Bridge"),
    ("src/core/bridge.ts", "export const IslandBridge = {", "IslandBridge"),
    ("src/settings/api.ts", "const settingsCommands = {", "settingsCommands"),
];

/// The functions of the object literal that the line `header` opens, each
/// with its code: one per `  name:` line, until the `};` that ends it.
fn object_functions(src: &str, header: &str) -> BTreeMap<String, String> {
    let start = src.find(header).unwrap_or_else(|| panic!("`{header}` is there")) + header.len();
    let body = &src[start..];
    let body = &body[..body.find("\n};").expect("the object ends with `};` on a line of its own")];
    let entry = Regex::new(r"^  (\w+):").unwrap();
    let (mut out, mut current) = (BTreeMap::<String, String>::new(), None);
    for line in code_lines(body) {
        if let Some(c) = entry.captures(line) {
            current = Some(c[1].to_string());
        }
        if let Some(name) = &current {
            let code = out.entry(name.clone()).or_default();
            code.push_str(line);
            code.push('\n');
        }
    }
    out
}

/// The keys of an object literal's inside: `key: value`, `"key": value` and
/// the shorthand `key`. A spread or a computed key cannot be read.
fn keys(inside: &str) -> Result<BTreeSet<String>, String> {
    let named = Regex::new(r#"^(?:(\w+)|"([\w-]+)"|'([\w-]+)')\s*(?::|$)"#).unwrap();
    let mut out = BTreeSet::new();
    for part in split_ts(inside).into_iter().map(str::trim).filter(|p| !p.is_empty()) {
        let c = named.captures(part).ok_or_else(|| format!("cannot tell the key of `{part}`"))?;
        out.insert(c.iter().skip(1).flatten().next().expect("one group matched").as_str().to_string());
    }
    Ok(out)
}

/// The key sets the argument expression `args` can send: one per object
/// literal at its top level, and none at all when it can be `undefined` or
/// `null` instead.
fn alternatives(args: &str) -> Result<Vec<BTreeSet<String>>, String> {
    let (mut sends, mut outside, mut open) = (Vec::new(), String::new(), None);
    for (at, c, depth) in code_chars(args) {
        match (c, depth, open) {
            ('{', 0, None) => open = Some(at + 1),
            ('}', 0, Some(from)) => {
                sends.push(keys(&args[from..at])?);
                open = None;
            }
            (_, 0, None) => outside.push(c),
            _ => {}
        }
    }
    if Regex::new(r"\b(?:undefined|null)\b").unwrap().is_match(&outside) {
        sends.push(BTreeSet::new());
    }
    if sends.is_empty() {
        return Err(format!("sends `{}`, which is not an object literal", args.trim()));
    }
    Ok(sends)
}

/// What one wrapper function does, from its code.
fn wrapper(name: &str, code: &str) -> Wrapper {
    let invoke =
        Regex::new(r#"(?s)\b(?:call|callOrThrow|invoke|invokeOrThrow|invokeOrNull)(?:<.*?>)?\(\s*"(\w+)"\s*([,)])"#)
            .unwrap();
    let hands = Regex::new(r"\bBridge\.(\w+)\(").unwrap();
    let calls: Vec<_> = invoke.captures_iter(code).collect();
    let handed: Vec<_> = hands.captures_iter(code).collect();
    match (calls.as_slice(), handed.as_slice()) {
        ([c], []) => {
            let command = c[1].to_string();
            let sends = if &c[2] == ")" {
                vec![BTreeSet::new()]
            } else {
                let args = &code[c.get(0).unwrap().end()..];
                let end = code_chars(args)
                    .into_iter()
                    .find(|&(_, ch, depth)| ch == ')' && depth == 0)
                    .unwrap_or_else(|| panic!("{name}: the call to {command} does not close"))
                    .0;
                alternatives(&args[..end]).unwrap_or_else(|e| panic!("{name}: {e}"))
            };
            Wrapper::Invokes { command, sends }
        }
        ([], [h]) => Wrapper::Hands(h[1].to_string()),
        _ => panic!("{name}: one command (or one Bridge function) per wrapper function; read:\n{code}"),
    }
}

/// Every wrapper function, as `Object.name`.
fn wrappers() -> BTreeMap<String, Wrapper> {
    let mut out = BTreeMap::new();
    for (file, header, object) in WRAPPERS {
        for (name, code) in object_functions(&read(file), header) {
            let name = format!("{object}.{name}");
            let w = wrapper(&name, &code);
            out.insert(name, w);
        }
    }
    out
}

/// The command `object.name` invokes in the end, if it is a wrapper function.
fn command_of(wrappers: &BTreeMap<String, Wrapper>, object: &str, name: &str) -> Option<String> {
    let object = match object {
        "api" if wrappers.contains_key(&format!("settingsCommands.{name}")) => "settingsCommands",
        "api" => "Bridge",
        other => other,
    };
    match wrappers.get(&format!("{object}.{name}"))? {
        Wrapper::Invokes { command, .. } => Some(command.clone()),
        Wrapper::Hands(to) => command_of(wrappers, "Bridge", to),
    }
}

#[test]
fn each_wrapper_invokes_a_registered_command_with_the_keys_it_reads() {
    let commands = rust_commands();
    let registered = crate::tests::registered_commands();
    for command in &registered {
        assert!(commands.contains_key(command), "run() registers `{command}`: no #[tauri::command] fn {command} found");
    }
    let wrappers = wrappers();
    assert!(wrappers.len() > 60, "{:?}", wrappers.keys());
    let mut wrapped = BTreeSet::new();
    for (name, w) in &wrappers {
        match w {
            Wrapper::Invokes { command, sends } => {
                assert!(registered.contains(command), "{name} invokes `{command}`, which run() does not register");
                wrapped.insert(command.as_str());
                let takes = &commands[command];
                let reads: BTreeSet<&str> = takes.iter().map(|a| a.key.as_str()).collect();
                for sent in sends {
                    for key in sent {
                        assert!(reads.contains(key.as_str()), "{name} sends `{key}`; `{command}` reads {reads:?}");
                    }
                    for arg in takes.iter().filter(|a| !a.optional) {
                        assert!(sent.contains(&arg.key), "{name} leaves out `{}`, which `{command}` needs", arg.key);
                    }
                }
            }
            Wrapper::Hands(to) => assert!(
                matches!(wrappers.get(&format!("Bridge.{to}")), Some(Wrapper::Invokes { .. })),
                "{name} hands over to Bridge.{to}, which invokes no command"
            ),
        }
    }
    for command in &registered {
        assert!(wrapped.contains(command.as_str()), "`{command}` has no function in core/bridge.ts or settings/api.ts");
    }
    // `command_of` reads `api.x` as the settings window builds `api`.
    assert!(read("src/settings/api.ts").contains("= { ...Bridge, ...settingsCommands, onEvent, mock: false };"));
}

/// The reading itself: what a wrapper sends, and what it may leave out.
#[test]
fn a_wrapper_is_read_as_it_runs() {
    let read = |code: &str| match wrapper("t", code) {
        Wrapper::Invokes { command, sends } => (command, sends),
        Wrapper::Hands(to) => (format!("-> {to}"), Vec::new()),
    };
    let set = |keys: &[&str]| keys.iter().map(|k| k.to_string()).collect::<BTreeSet<_>>();
    assert_eq!(read(r#"  a: () => call<void>("buddy_ready"),"#), ("buddy_ready".into(), vec![set(&[])]));
    assert_eq!(
        read(
            r#"  a: (x?: number) => call<{ a: string; b?: number }>("m", { x: x == null ? null : Math.max(0, x), y, "z-z": 1 }),"#
        ),
        ("m".into(), vec![set(&["x", "y", "z-z"])])
    );
    assert_eq!(
        read(r#"  a: (p?: string) => call<R>("hooks_health", p ? { provider: p } : undefined),"#),
        ("hooks_health".into(), vec![set(&["provider"]), set(&[])])
    );
    assert_eq!(
        read("  a: (id: string, o = {}) =>\n    callOrThrow<void>(\"d\", {\n      requestId: id,\n      opts: { message: o.m ?? null, stop: false },\n    }),"),
        ("d".into(), vec![set(&["requestId", "opts"])])
    );
    assert_eq!(read("  boot: () => Bridge.boot() as Promise<BootInfo | null>,").0, "-> boot");
    for unreadable in [r#"call("x", args)"#, r#"call("x", { ...rest })"#, r#"call("x", { [k]: 1 })"#] {
        assert!(std::panic::catch_unwind(|| wrapper("t", unreadable)).is_err(), "{unreadable}");
    }
    assert_eq!(camel("tz_offset_min"), "tzOffsetMin");
    assert_eq!(split_rust("app: AppHandle, log: State<'_, audit::Log>, days: Option<Vec<f64>>,").len(), 4);
}

// ── Which window calls what ─────────────────────────────────────────────────

/// The windows and the page each one loads (tauri.conf.json for the island,
/// lib.rs `page_url` for the others).
const PAGES: [(&str, &str); 4] =
    [("island", "index.html"), ("settings", "settings.html"), ("buddy", "buddy.html"), ("talk", "talk.html")];

/// Modules that only run in a plain browser, against made-up data: the
/// island's demo and the settings window's mock api.
const BROWSER_ONLY: [&str; 2] = ["src/demo.ts", "src/settings/mock.ts"];

/// The TypeScript module `spec` names when `from` imports it; None for a
/// package or a file that is not TypeScript (a stylesheet).
fn resolve(from: &str, spec: &str) -> Option<String> {
    if !spec.starts_with('.') {
        return None;
    }
    let base = repo().join(from).parent()?.join(spec);
    let mut tries = vec![PathBuf::from(format!("{}.ts", base.display())), base.join("index.ts")];
    if spec.ends_with(".ts") {
        tries.insert(0, base);
    }
    tries.into_iter().find(|p| p.is_file()).map(|p| rel(&p))
}

/// The modules a page runs: its script and everything that imports, but not
/// what is imported for its types alone.
fn modules(page: &str) -> BTreeSet<String> {
    let script = Regex::new(r#"<script type="module" src="/([^"]+)""#).unwrap();
    let entry = script.captures(&read(page)).unwrap_or_else(|| panic!("{page} loads a script"))[1].to_string();
    let static_import = Regex::new(r#"\b(?:import|export)\s+(type\s+)?[^;]*?\bfrom\s*["']([^"']+)["']"#).unwrap();
    let other_import = Regex::new(r#"(?m)\bimport\(\s*["']([^"']+)["']\s*\)|^import\s+["']([^"']+)["']"#).unwrap();
    let (mut seen, mut todo) = (BTreeSet::new(), vec![entry]);
    while let Some(module) = todo.pop() {
        if BROWSER_ONLY.contains(&module.as_str()) || !seen.insert(module.clone()) {
            continue;
        }
        let src = read(&module);
        let specs = static_import.captures_iter(&src).filter(|c| c.get(1).is_none()).map(|c| c[2].to_string()).chain(
            other_import
                .captures_iter(&src)
                .filter_map(|c| c.iter().skip(1).flatten().next())
                .map(|m| m.as_str().to_string()),
        );
        todo.extend(specs.filter_map(|spec| resolve(&module, &spec)));
    }
    seen
}

/// The wrapper functions a module names: `Bridge.x`, `IslandBridge.x`, and
/// `api.x` where it imports the settings window's `api`.
fn references(src: &str) -> Vec<(String, String)> {
    let named = Regex::new(r"(?:^|[^\w.$])(Bridge|IslandBridge|api)\.(\w+)").unwrap();
    let imports_api = Regex::new(r"import\s*\{[^}]*\bapi\b[^}]*\}\s*from").unwrap().is_match(src);
    code_lines(src)
        .flat_map(|line| named.captures_iter(line).map(|c| (c[1].to_string(), c[2].to_string())).collect::<Vec<_>>())
        .filter(|(object, _)| object != "api" || imports_api)
        .collect()
}

#[test]
fn each_window_may_call_exactly_the_commands_its_pages_call() {
    let wrappers = wrappers();
    let mut context = crate::context();
    let acl = context.runtime_authority_mut();
    let can =
        |window: &str, command: &str| acl.resolve_access(command, window, window, &tauri::ipc::Origin::Local).is_some();
    let mut callers: BTreeMap<String, BTreeSet<&str>> = BTreeMap::new();
    for (window, page) in PAGES {
        let modules = modules(page);
        assert!(modules.len() > 3, "{page}: {modules:?}");
        for module in modules {
            for (object, name) in references(&read(&module)) {
                let Some(command) = command_of(&wrappers, &object, &name) else { continue };
                assert!(
                    can(window, &command),
                    "{module} calls {object}.{name} (`{command}`) in the {window} window, which may not call it \
                     (permissions/windows.toml)"
                );
                callers.entry(command).or_default().insert(window);
            }
        }
    }
    // The other way round: a window is let call only what one of its pages calls.
    for command in crate::tests::registered_commands() {
        let granted: BTreeSet<&str> = PAGES.iter().map(|&(w, _)| w).filter(|w| can(w, &command)).collect();
        let calling = callers.get(&command).cloned().unwrap_or_default();
        assert_eq!(granted, calling, "the windows that may call `{command}` are the ones whose pages call it");
    }
}

#[test]
fn a_page_is_read_from_its_script_down_its_imports() {
    let island = modules("index.html");
    for m in ["src/main.ts", "src/island/island.ts", "src/core/bridge.ts", "src/core/agenda.ts", "src/ui/assistant.ts"]
    {
        assert!(island.contains(m), "{m}: {island:?}");
    }
    let settings = modules("settings.html");
    assert!(settings.contains("src/settings/api.ts") && settings.contains("src/settings/tabs/kurallar.ts"));
    assert!(!settings.contains("src/settings/mock.ts") && !island.contains("src/demo.ts"));
    assert!(!settings.contains("src/island/island.ts") && !modules("buddy.html").contains("src/island/island.ts"));
    let src = "import { api } from \"../api\";\n// api.saveSettings()\nconst x = api.rulesTest(1); // api.auditClear\n\
               await Bridge.boot(); IslandBridge.recap([], 0); fooBridge.log(); x.api.notify();";
    assert_eq!(
        references(src),
        [("api", "rulesTest"), ("Bridge", "boot"), ("IslandBridge", "recap")]
            .map(|(o, n)| (o.to_string(), n.to_string()))
            .to_vec()
    );
    assert!(references("const api = make(); api.notify();").is_empty());
}

// ── Values both sides keep ──────────────────────────────────────────────────

/// Reads a TypeScript literal as JSON: a string, a number, `true`, `false`,
/// `null`, an array, or an object with plain or quoted keys. A spread
/// (`...NAME`, `...NAME.key`) takes its items from `names`.
struct Literal<'a> {
    text: &'a str,
    at: usize,
    names: &'a BTreeMap<&'a str, Value>,
}

impl Literal<'_> {
    fn rest(&self) -> &str {
        &self.text[self.at..]
    }

    fn skip_space(&mut self) {
        self.at = self.text.len() - self.rest().trim_start().len();
    }

    fn eat(&mut self, token: &str) -> bool {
        self.skip_space();
        let found = self.rest().starts_with(token);
        if found {
            self.at += token.len();
        }
        found
    }

    /// A name, a dotted name or a number.
    fn word(&mut self) -> String {
        self.skip_space();
        let rest = self.rest();
        let len = rest.find(|c: char| !(c.is_alphanumeric() || "_.$-".contains(c))).unwrap_or(rest.len());
        let word = rest[..len].to_string();
        self.at += len;
        word
    }

    fn string(&mut self) -> String {
        self.skip_space();
        let quote = self.rest().chars().next().expect("a string");
        self.at += 1;
        let (mut out, mut end) = (String::new(), None);
        let mut chars = self.rest().char_indices();
        while let Some((at, c)) = chars.next() {
            match c {
                '\\' => out.push(match chars.next().expect("an escape").1 {
                    'n' => '\n',
                    't' => '\t',
                    'u' | 'x' => panic!("a \\u or \\x escape: write the character"),
                    e => e,
                }),
                c if c == quote => {
                    end = Some(at + 1);
                    break;
                }
                c => out.push(c),
            }
        }
        self.at += end.expect("the string closes");
        out
    }

    fn value(&mut self) -> Value {
        if self.eat("[") {
            let mut items = Vec::new();
            while !self.eat("]") {
                if self.eat("...") {
                    let name = self.word();
                    match self.names.get(name.as_str()) {
                        Some(Value::Array(spread)) => items.extend(spread.iter().cloned()),
                        _ => panic!("cannot spread `{name}`"),
                    }
                } else {
                    items.push(self.value());
                }
                self.eat(",");
            }
            Value::Array(items)
        } else if self.eat("{") {
            let mut map = Map::new();
            while !self.eat("}") {
                let key = if self.rest().starts_with(['"', '\'']) { self.string() } else { self.word() };
                assert!(self.eat(":"), "a `:` after the key {key}");
                let value = self.value();
                map.insert(key, value);
                self.eat(",");
            }
            Value::Object(map)
        } else if self.rest().starts_with(['"', '\'']) {
            Value::String(self.string())
        } else {
            match self.word().as_str() {
                "true" => Value::Bool(true),
                "false" => Value::Bool(false),
                "null" => Value::Null,
                n => serde_json::json!(n
                    .replace('_', "")
                    .parse::<f64>()
                    .unwrap_or_else(|_| panic!("not a literal: `{n}`"))),
            }
        }
    }
}

/// The value of `const name = …` in `src` (exported or not), read as a literal.
fn ts_value(src: &str, name: &str, names: &BTreeMap<&str, Value>) -> Value {
    let start = Regex::new(&format!(r"(?m)^(?:export )?const {name}\b[^=]*= "))
        .unwrap()
        .find(src)
        .unwrap_or_else(|| panic!("`const {name} = …` is there"))
        .end();
    Literal { text: src, at: start, names }.value()
}

/// A literal's number.
fn number(value: &Value) -> f64 {
    value.as_f64().unwrap_or_else(|| panic!("a number: {value}"))
}

/// A literal object's keys.
fn object_keys(value: &Value) -> BTreeSet<String> {
    value.as_object().unwrap_or_else(|| panic!("an object: {value}")).keys().cloned().collect()
}

/// JSON values alike, numbers by value: Rust writes `15.0` where a page writes `15`.
fn alike(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y).all(|(x, y)| alike(x, y)),
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|w| alike(v, w)))
        }
        _ => a == b,
    }
}

/// The fields of the TypeScript interface or object type whose first line
/// is `header`, then its type (if any), then `{`.
fn ts_fields(src: &str, header: &str) -> BTreeSet<String> {
    let lines: Vec<&str> = src.lines().collect();
    let start = lines
        .iter()
        .position(|l| l.strip_prefix(header).is_some_and(|rest| rest.starts_with([' ', '{', '<'])) && l.ends_with('{'))
        .unwrap_or_else(|| panic!("`{header} … {{` is there"));
    let field = Regex::new(r"^  (\w+)\??:").unwrap();
    lines[start + 1..]
        .iter()
        .take_while(|l| !l.starts_with('}'))
        .filter_map(|l| field.captures(l).map(|c| c[1].to_string()))
        .collect()
}

/// The keys Rust writes for `value`.
fn rust_fields(value: &impl serde::Serialize) -> BTreeSet<String> {
    object_keys(&serde_json::to_value(value).expect("serialisable"))
}

/// The `min` and `max` of the settings slider whose value is `s.field`.
fn slider(src: &str, field: &str) -> (u32, u32) {
    let at = src.find(&format!("value: s.{field},")).unwrap_or_else(|| panic!("a slider for {field}"));
    let options = &src[at..at + src[at..].find("})").expect("the slider's options end")];
    let end = |key: &str| -> u32 {
        Regex::new(&format!(r"\b{key}: (\d+),"))
            .unwrap()
            .captures(options)
            .unwrap_or_else(|| panic!("{field}'s slider has a plain `{key}`"))[1]
            .parse()
            .unwrap()
    };
    (end("min"), end("max"))
}

#[test]
fn the_pages_wait_for_a_decision_as_long_as_rust_and_the_relay_longer() {
    let none = BTreeMap::new();
    let window = number(&ts_value(&read("src/core/state.ts"), "DECISION_WINDOW_MS", &none));
    assert_eq!(window, crate::pipe::DECISION_TIMEOUT.as_millis() as f64, "state.ts DECISION_WINDOW_MS");
    let budget = Regex::new(r"const DECISION_BUDGET: Duration = Duration::from_secs\((\d+)\);")
        .unwrap()
        .captures(&read("hook/src/main.rs"))
        .expect("the relay's DECISION_BUDGET")[1]
        .parse::<u64>()
        .unwrap();
    assert!(crate::pipe::DECISION_TIMEOUT.as_secs() < budget, "Rust answers before the relay stops waiting");
}

/// settings-model.ts `DEFAULT_EVENTS`: `ALL_EVENTS` without the one it filters out.
fn ts_default_events(model: &str) -> Vec<Value> {
    let left_out =
        Regex::new(r#"export const DEFAULT_EVENTS: string\[\] = ALL_EVENTS\.filter\(\(e\) => e !== "(\w+)"\);"#)
            .unwrap()
            .captures(model)
            .expect("DEFAULT_EVENTS is ALL_EVENTS but one")[1]
            .to_string();
    let all = ts_value(model, "ALL_EVENTS", &BTreeMap::new());
    all.as_array()
        .expect("ALL_EVENTS is a list")
        .iter()
        .filter(|e| e.as_str() != Some(left_out.as_str()))
        .cloned()
        .collect()
}

#[test]
fn the_lists_both_sides_keep_are_the_same() {
    let none = BTreeMap::new();
    let model = read("src/core/settings-model.ts");
    let strings = |v: &Value| -> Vec<String> {
        v.as_array()
            .unwrap_or_else(|| panic!("an array: {v}"))
            .iter()
            .map(|s| s.as_str().unwrap().to_string())
            .collect()
    };
    // The hook events, in the same order.
    let events = strings(&ts_value(&model, "ALL_EVENTS", &none));
    assert_eq!(events, settings::ALL_EVENTS, "settings-model.ts ALL_EVENTS");
    // A fresh install's events: all but one, on both sides.
    let defaults = strings(&Value::Array(ts_default_events(&model)));
    assert_eq!(defaults, settings::default_events(), "settings-model.ts DEFAULT_EVENTS");
    // The deny reasons a fresh install offers, in both languages.
    let reasons = ts_value(&model, "DEFAULT_DENY_REASONS", &none);
    assert_eq!(strings(&reasons["tr"]), settings::default_deny_reasons("tr"), "DEFAULT_DENY_REASONS.tr");
    assert_eq!(strings(&reasons["en"]), settings::default_deny_reasons("en"), "DEFAULT_DENY_REASONS.en");
    // The weather card's cities: Rust has where they are, the page their names.
    let cities = object_keys(&ts_value(&read("src/core/island-widgets.ts"), "WEATHER_CITIES", &none));
    let rust_cities: BTreeSet<String> = crate::widgets::weather::CITIES.iter().map(|(id, ..)| id.to_string()).collect();
    assert_eq!(cities, rust_cities, "island-widgets.ts WEATHER_CITIES");
    // What one goes out for, whose pollen is counted, and how many places and times the card takes.
    use crate::widgets::weather;
    let outside = read("src/core/outside.ts");
    assert_eq!(strings(&ts_value(&outside, "OUTINGS", &none)), weather::OUTINGS, "outside.ts OUTINGS");
    assert_eq!(number(&ts_value(&outside, "MOST", &none)), weather::MOST as f64, "outside.ts MOST");
    assert_eq!(strings(&ts_value(&read("src/core/air.ts"), "PLANTS", &none)), weather::PLANTS, "air.ts PLANTS");
    // The sound cues a file of the user's may replace.
    let sound = read("src/core/sound.ts");
    let union = Regex::new(r"(?s)export type SoundName =(.*?);").unwrap().captures(&sound).expect("SoundName is there");
    let cues: BTreeSet<String> =
        Regex::new(r#""([a-z]+)""#).unwrap().captures_iter(&union[1]).map(|c| c[1].to_string()).collect();
    let rust_cues: BTreeSet<String> = crate::sounds::CUES.iter().map(|c| c.to_string()).collect();
    assert_eq!(cues, rust_cues, "sound.ts SOUNDS");
    // The agents whose turn "Deny and stop" can't end, and the longest message to one.
    let go_on = strings(&ts_value(&read("src/ui/views.ts"), "GO_ON", &none));
    let rust_go_on: Vec<&str> = crate::agents::names().filter(|agent| !crate::agents::can_stop(agent)).collect();
    assert_eq!(go_on, rust_go_on, "views.ts GO_ON");
    let longest = number(&ts_value(&read("src/ui/tell.ts"), "MAX_TOLD", &none));
    assert_eq!(longest, crate::tell::MAX_TEXT as f64, "tell.ts MAX_TOLD");
    // The agents that can be told of a file (launch/who.rs), by the names of their sessions.
    let takes = strings(&ts_value(&read("src/core/enclosed.ts"), "TAKES_FILES", &none));
    let knows = |name: &&str| crate::launch::who::by_id(&crate::agents::connection_of(name)).is_some();
    let rust_takes: Vec<&str> = crate::agents::names().filter(knows).collect();
    assert_eq!(takes, rust_takes, "enclosed.ts TAKES_FILES");
    assert_eq!(takes.len(), crate::launch::who::AGENTS.len(), "each of them, and nobody else");
    // The agents that can be connected, and how many tools of the user's own.
    let agents = strings(&ts_value(&read("src/settings/agent-state.ts"), "AGENT_PROVIDERS", &none));
    let rust_agents: Vec<&str> = crate::agent_hooks::Provider::all().map(|provider| provider.name()).collect();
    assert_eq!(agents, rust_agents, "agent-state.ts AGENT_PROVIDERS");
    let others = number(&ts_value(&read("src/core/settings-model.ts"), "OTHER_AGENTS", &none));
    assert_eq!(others, settings::OTHER_AGENTS as f64, "settings-model.ts OTHER_AGENTS");
    // Where the brake may stand, in the order the settings window shows.
    let brake = strings(&ts_value(&read("src/core/settings-model.ts"), "BRAKE", &none));
    assert_eq!(brake, settings::BRAKE, "settings-model.ts BRAKE");
    // Day and night, and how far the desktop mascot goes.
    let tones = strings(&ts_value(&read("src/ui/tone.ts"), "TONES", &none));
    assert_eq!(tones, settings::TONES, "ui/tone.ts TONES");
    let model = read("src/core/settings-model.ts");
    assert_eq!(strings(&ts_value(&model, "MINDS", &none)), crate::mind::MINDS, "settings-model.ts MINDS");
    let searches: Vec<_> = crate::open::SEARCHES.iter().map(|(id, _)| *id).collect();
    assert_eq!(strings(&ts_value(&model, "SEARCHES", &none)), searches, "settings-model.ts SEARCHES");
    let thoughts = strings(&ts_value(&model, "MIND_THOUGHTS", &none));
    assert_eq!(thoughts, crate::mind::THOUGHTS, "settings-model.ts MIND_THOUGHTS");
    let roam = strings(&ts_value(&read("src/core/settings-model.ts"), "BUDDY_ROAM", &none));
    assert_eq!(roam, crate::stroll::ROAM, "settings-model.ts BUDDY_ROAM");
    let motion = strings(&ts_value(&model, "BUDDY_MOTION", &none));
    assert_eq!(motion, crate::hold::MOTION, "settings-model.ts BUDDY_MOTION");
    // The island's pages, any of which can be hidden.
    let pages = strings(&ts_value(&read("src/core/settings-model.ts"), "ISLAND_PAGES", &none));
    assert_eq!(pages, crate::widgets::PAGES, "settings-model.ts ISLAND_PAGES");

    // The days a deleted file may be kept for.
    let days = ts_value(&read("src/core/settings-model.ts"), "UNDO_DAYS", &none);
    let rust_days: Vec<f64> = settings::UNDO_DAYS.iter().map(|d| f64::from(*d)).collect();
    assert_eq!(days, serde_json::json!(rust_days), "settings-model.ts UNDO_DAYS");
    let silence = ts_value(&read("src/core/settings-model.ts"), "TALK_SILENCE", &none);
    let rust_silence: Vec<f64> = settings::TALK_SILENCE.iter().map(|s| f64::from(*s)).collect();
    assert_eq!(silence, serde_json::json!(rust_silence), "settings-model.ts TALK_SILENCE");
    // What is said in words, and how.
    assert_eq!(strings(&ts_value(&model, "SPEAK_NEWS", &none)), settings::SPEAK_NEWS, "settings-model.ts SPEAK_NEWS");
    assert_eq!(
        strings(&ts_value(&model, "SPEAK_TONES", &none)),
        settings::SPEAK_TONES,
        "settings-model.ts SPEAK_TONES"
    );
    assert_eq!(strings(&ts_value(&model, "DICTATE_BY", &none)), settings::DICTATE_BY, "settings-model.ts DICTATE_BY");
    let rate = ts_value(&model, "SPEAK_RATE", &none);
    assert_eq!((number(&rate["min"]), number(&rate["max"])), settings::SPEAK_RATE, "settings-model.ts SPEAK_RATE");
    // What a day of the user's may be, and how many of their words are kept of it.
    let occasion = read("src/core/occasion.ts");
    assert_eq!(strings(&ts_value(&occasion, "KINDS", &none)), crate::occasion::KINDS, "occasion.ts KINDS");
    assert_eq!(
        number(&ts_value(&occasion, "LONGEST", &none)) as usize,
        crate::occasion::LONGEST,
        "occasion.ts LONGEST"
    );
    // What starts later, why it can't, and how a run has ended.
    let planned = read("src/core/planned.ts");
    let (why_not, most, ..) = crate::planned::known_to_the_pages();
    assert_eq!(strings(&ts_value(&planned, "NOT_PLANNED", &none)), why_not, "planned.ts NOT_PLANNED");
    assert_eq!(number(&ts_value(&planned, "MOST_PLANNED", &none)) as usize, most, "planned.ts MOST_PLANNED");
    assert_eq!(
        strings(&ts_value(&read("src/core/letter.ts"), "SEALS", &none)),
        crate::letter::SEALS,
        "letter.ts SEALS"
    );
    let longest = ts_value(&read("src/core/called.ts"), "LONGEST_NAME", &none);
    assert_eq!(number(&longest) as usize, settings::LONGEST_NAME, "called.ts LONGEST_NAME");
    // What a mascot wears: the first eight, what came after them for its head, and what is for its body.
    let wardrobe = read("src/core/outfit.ts");
    let pieces = |name: &str| strings(&ts_value(&wardrobe, name, &none));
    let first: Vec<&str> = settings::OUTFITS.iter().copied().filter(|p| !["none", "season"].contains(p)).collect();
    assert_eq!(pieces("OUTFITS"), first, "outfit.ts OUTFITS");
    assert_eq!(pieces("HATS"), settings::HATS, "outfit.ts HATS");
    assert_eq!(pieces("GARMENTS"), settings::GARMENTS[1..], "outfit.ts GARMENTS");
    assert_eq!(settings::GARMENTS[0], "none", "and nothing, which comes first as in GARMENT_PREFS");
    // The mascots.
    let mascots = object_keys(&ts_value(&read("src/core/mascot-theme.ts"), "MASCOT_THEMES", &none));
    let rust_mascots: BTreeSet<String> = settings::MASCOT_THEMES.iter().map(|m| m.to_string()).collect();
    assert_eq!(mascots, rust_mascots, "mascot-theme.ts MASCOT_THEMES");
    // The languages: the pages, Rust and the relay speak the same ones.
    let languages = object_keys(&ts_value(&read("src/i18n/core.ts"), "LANGS", &none));
    let rust_languages: BTreeSet<String> = crate::i18n::codes().map(str::to_string).collect();
    assert_eq!(languages, rust_languages, "core.ts LANGS");
    let relay = read("hook/src/main.rs");
    let words: BTreeSet<String> =
        Regex::new(r#"(?m)^    \("([\w-]+)", \[""#).unwrap().captures_iter(&relay).map(|c| c[1].to_string()).collect();
    assert_eq!(words, rust_languages, "hook/src/main.rs WORDS");
}

#[test]
fn the_ranges_the_pages_offer_are_the_ones_rust_keeps() {
    let none = BTreeMap::new();
    let model = read("src/core/settings-model.ts");
    let ms = |name: &str| number(&ts_value(&model, name, &none)) as u32;
    assert_eq!((ms("HOLD_MIN_MS"), ms("HOLD_MAX_MS")), settings::HOLD_MS, "settings-model.ts HOLD_MIN_MS, HOLD_MAX_MS");
    assert_eq!(ms("HOLD_CRITICAL_MAX_MS"), settings::HOLD_CRITICAL_MAX_MS, "settings-model.ts HOLD_CRITICAL_MAX_MS");
    let timer = read("src/core/focus.ts");
    let focus = |name: &str| number(&ts_value(&timer, name, &none)) as u32;
    assert_eq!((focus("FOCUS_MIN"), focus("FOCUS_MAX")), settings::FOCUS_MINUTES, "the island's focus − / +");
    let (island, mascot) = (read("src/settings/tabs/ada.ts"), read("src/settings/tabs/maskot.ts"));
    assert_eq!(slider(&mascot, "buddySize"), settings::BUDDY_SIZE, "the desktop mascot's size slider");
    assert_eq!(slider(&island, "islandMascotSize"), settings::ISLAND_MASCOT_SIZE, "the island mascot's size slider");
}

/// The mascot's window and what its page draws in it: the page has to know where
/// in the window its feet are, or it would jump whenever the window is fitted.
#[test]
fn the_mascot_stands_where_both_sides_say() {
    let none = BTreeMap::new();
    let page = read("src/buddy/main.ts");
    let (w, h) = crate::buddy::size_for(100);
    assert!(page.contains(&format!("const ROOM = {{ width: {w}, height: {h} }} as const;")), "main.ts ROOM");
    assert_eq!(number(&ts_value(&page, "GROUND_GAP", &none)), crate::buddy::GROUND, "main.ts GROUND_GAP");
    let (_, most) = settings::BUDDY_SIZE;
    assert_eq!(most, 200, "main.ts WIDE and TALL are twice the window at 100 %");
}

#[test]
fn settings_and_the_boot_info_have_the_same_fields_and_defaults_on_both_sides() {
    let none = BTreeMap::new();
    let model = read("src/core/settings-model.ts");
    let bridge = read("src/core/bridge.ts");
    for (rust, ts) in [
        (rust_fields(&Settings::default()), "export interface Settings"),
        (rust_fields(&settings::Hotkeys::default()), "export interface Hotkeys"),
        (rust_fields(&settings::UserRule::default()), "export interface UserRule"),
        (rust_fields(&settings::ProjectPolicy::default()), "export interface ProjectPolicy"),
        (rust_fields(&crate::agent_hooks::Tool::default()), "export interface OtherAgent"),
        (rust_fields(&settings::AudioDevice::default()), "export interface AudioDevice"),
    ] {
        assert_eq!(rust, ts_fields(&model, ts), "settings-model.ts `{ts}`");
    }
    let knitted = ts_fields(&read("src/core/pastime.ts"), "export interface Knitted");
    assert_eq!(rust_fields(&crate::knitted::Knitted::default()), knitted, "pastime.ts `Knitted`");
    let tile = crate::shelf::Tile { id: String::new(), name: String::new(), inside: String::new(), folder: false };
    let tiles = ts_fields(&read("src/core/shelf.ts"), "export interface Tile");
    assert_eq!(rust_fields(&tile), tiles, "shelf.ts `Tile`");

    let (.., one, run) = crate::planned::known_to_the_pages();
    let planned = read("src/core/planned.ts");
    assert_eq!(rust_fields(&one), ts_fields(&planned, "export interface Planned"), "planned.ts `Planned`");
    assert_eq!(rust_fields(&run), ts_fields(&planned, "export interface Run"), "planned.ts `Run`");

    // A fresh install's settings, as the browser preview shows them.
    let reasons = ts_value(&model, "DEFAULT_DENY_REASONS", &none);
    let names = BTreeMap::from([
        ("DEFAULT_EVENTS", Value::Array(ts_default_events(&model))),
        ("DEFAULT_DENY_REASONS.tr", reasons["tr"].clone()),
    ]);
    let page = ts_value(&model, "DEFAULT_SETTINGS", &names);
    let rust = serde_json::to_value(Settings::default()).unwrap();
    assert_eq!(object_keys(&page), object_keys(&rust), "settings-model.ts DEFAULT_SETTINGS");
    for (key, value) in rust.as_object().unwrap() {
        // Rust words them in the system's language; the preview in Turkish
        // (compared above, list by list).
        if key != "denyReasons" {
            assert!(alike(value, &page[key]), "DEFAULT_SETTINGS.{key}: {} here, {value} in Rust", page[key]);
        }
    }

    // What the pages learn at start: the island's BootInfo, and the settings
    // window's own fields on top of it.
    let info = crate::BootInfo {
        settings: Settings::default(),
        first_start: false,
        voice_gone: false,
        system_lang: "en",
        hooks_lost: false,
        hooks_old: false,
        hooks_unreadable: false,
        agents_lost: Vec::new(),
        screen: crate::island::ScreenInfo { x: 0.0, y: 0.0, width: 1.0, height: 1.0, scale: 1.0 },
        seat: crate::place::Seat::as_it_was("center", "top", crate::place::PANEL_H),
        version: String::new(),
        hook_path: String::new(),
        platform: crate::sys::PLATFORM,
        fullscreen_supported: false,
        call_supported: false,
        carries: false,
        wayland: false,
        settings_load_error: Some(String::new()),
        hold_approvals: false,
        accident: None,
        hotkey_letters: Vec::new(),
        hooks: crate::HookConnections::default(),
    };
    let mut page_fields = ts_fields(&bridge, "export interface BootInfo");
    page_fields.extend(ts_fields(&read("src/settings/api.ts"), "export type BootInfo ="));
    assert_eq!(rust_fields(&info), page_fields, "bridge.ts and settings/api.ts `BootInfo`");
    assert_eq!(rust_fields(&info.hooks), ts_fields(&bridge, "export interface HookConnections"), "HookConnections");
}

/// What lies in a session's box, and what its agent has painted: nothing the page has of one says where it lies.
#[test]
fn the_page_knows_a_picture_by_its_number() {
    let lies = crate::launch::files::new(repo(), false).expect("the repository is there");
    let lies = rust_fields(&crate::launch::files::Shown::of(&lies));
    let launcher = read("src/core/launcher.ts");
    assert_eq!(lies, ts_fields(&launcher, "export interface LaunchFile"), "launcher.ts `LaunchFile`");
    let page = read("src/core/made.ts");
    let made = rust_fields(&crate::made::Told::default());
    assert_eq!(made, ts_fields(&page, "export interface Made"), "made.ts `Made`");
    assert!(!lies.contains("path") && !made.contains("path"));
    // And why it gets none.
    use crate::picture_head::No;
    let why = [No::Gone, No::Large, No::Broken].map(|no| serde_json::to_value(no).expect("a word"));
    assert_eq!(ts_value(&page, "NOT_SHOWN", &BTreeMap::new()), Value::from(why.to_vec()), "made.ts NOT_SHOWN");
}

#[test]
fn a_literal_is_read_as_the_page_writes_it() {
    let names = BTreeMap::from([("XS", serde_json::json!([1, 2]))]);
    let src = "const A = 1;\nexport const B: Record<\"a\", string[]> = {\n  a: [\"x\", 'y\\'s'],\n  \"b-c\": { d: null, e: true },\n  f: [...XS, 3_000, 0.5],\n} as const;";
    assert_eq!(ts_value(src, "A", &names), serde_json::json!(1.0));
    assert_eq!(
        ts_value(src, "B", &names),
        serde_json::json!({ "a": ["x", "y's"], "b-c": { "d": null, "e": true }, "f": [1, 2, 3000.0, 0.5] })
    );
    assert!(alike(&serde_json::json!({ "n": 15.0 }), &serde_json::json!({ "n": 15 })));
    assert!(!alike(&serde_json::json!([1]), &serde_json::json!([1, 1])));
    let fields = "export interface X {\n  a: string;\n  /** b */\n  b?: number;\n  c: { d: number };\n}\nexport interface Y {\n  z: 1;\n}";
    assert_eq!(ts_fields(fields, "export interface X"), ["a", "b", "c"].map(String::from).into());
}

// ── Formats both sides read ─────────────────────────────────────────────────
//
// Fixtures under tests/fixtures/ hold what Rust writes and what the pages make
// of it; the front-end tests (`npm run test:ts`) read the same files.

/// The cases of a shared fixture.
pub(crate) fn fixture(name: &str) -> Vec<Value> {
    let doc: Value = serde_json::from_str(&read(&format!("tests/fixtures/{name}")))
        .unwrap_or_else(|e| panic!("tests/fixtures/{name}: {e}"));
    let cases = doc["cases"].as_array().unwrap_or_else(|| panic!("tests/fixtures/{name} has no cases")).clone();
    assert!(!cases.is_empty(), "tests/fixtures/{name} has no cases");
    cases
}

fn text<'a>(case: &'a Value, key: &str) -> &'a str {
    case[key].as_str().unwrap_or_else(|| panic!("`{key}` in {case}"))
}

#[test]
fn the_review_dialog_is_tested_with_the_diff_rust_writes() {
    // review.ts counts the lines of this diff, and a diff with none added or
    // removed leaves nothing to approve.
    for case in fixture("hook-diff.json") {
        let want = match case["diffTr"].as_str() {
            Some(tr) if crate::i18n::is_tr() => tr,
            _ => text(&case, "diff"),
        };
        assert_eq!(
            crate::hooks::unified_diff(text(&case, "before"), text(&case, "after")),
            want,
            "{}",
            text(&case, "name")
        );
    }
}

#[test]
fn the_rule_tester_builds_the_inputs_the_engine_reads() {
    // tester.ts shapes a typed target like a real request of the tool: the
    // engine must read it as that kind of request, with that target.
    for case in fixture("tester-inputs.json") {
        let tool = text(&case, "tool");
        let a = crate::risk::assess(tool, &case["input"], "/home/dev/app", false);
        assert_eq!(serde_json::to_value(a.kind).unwrap(), case["kind"], "{tool}: kind");
        let target = case.get("engineTarget").map_or_else(|| text(&case, "target"), |_| text(&case, "engineTarget"));
        assert_eq!(a.target, target, "{tool}: target");
    }
}

#[test]
fn the_history_counts_by_the_day_boundaries_the_page_checks() {
    // days.ts sends local midnights only when Rust will take them; otherwise
    // both fall back to today's offset, so the list and the counts agree.
    for case in fixture("day-starts.json") {
        let starts: Vec<f64> =
            case["starts"].as_array().expect("starts").iter().map(|v| v.as_f64().expect("a number")).collect();
        let days = case["days"].as_u64().expect("days") as usize;
        let valid = case["valid"].as_bool().expect("valid");
        assert_eq!(crate::audit::local_midnights(&starts, days).is_some(), valid, "{}", text(&case, "name"));
    }
}

#[test]
fn the_pages_know_every_error_code_rust_answers_with() {
    // Settings shows these in its own words (api.ts `errCode`, `errText`); an
    // unknown code would reach the user as a bare `save_failed`.
    let io = crate::settings::SaveError::Io(std::io::Error::other("disk full")).code();
    let imported = crate::settings::parse_copy(b"[]").expect_err("an array is not a settings file");
    let rust: BTreeSet<String> = [
        crate::hooks::STALE.to_string(),
        crate::hooks::RELAY_MISSING.to_string(),
        crate::settings::SaveError::Unreadable.code(),
        io.split(':').next().unwrap_or_default().to_string(),
        imported,
        crate::settings::parse_rules_import(b"[]").expect_err("an array is not a rule set"),
        crate::undo::GONE.to_string(),
    ]
    .into_iter()
    .chain(crate::far::SORRY.map(str::to_string))
    .collect();
    let api = read("src/settings/api.ts");
    let page: BTreeSet<String> = match ts_value(&api, "CODES", &BTreeMap::new()) {
        Value::Array(codes) => codes.iter().map(|c| c.as_str().expect("a code").to_string()).collect(),
        other => panic!("api.ts CODES: {other}"),
    };
    assert_eq!(rust, page, "settings/api.ts CODES");
    let code = format!("\"{}\"", crate::undo::GONE);
    assert!(read("src/island/island.ts").contains(&code), "the island never checks for {code}");
    // The island compares the agenda's answers as they are.
    let island = read("src/ui/cards/day.ts") + &read("src/core/agenda.ts");
    for code in [crate::agenda::FULL, crate::agenda::UNREADABLE] {
        assert!(island.contains(&format!("\"{code}\"")), "the island never checks for `{code}`");
    }
}

/// How a machine stands, and why it isn't there: the page has a word for each (src/settings/machines.ts).
#[test]
fn the_page_knows_every_way_a_machine_can_stand() {
    let api = read("src/settings/api.ts");
    let listed = |name: &str| -> Vec<String> {
        serde_json::from_value(ts_value(&api, name, &BTreeMap::new())).unwrap_or_else(|err| panic!("{name}: {err}"))
    };
    let (line, why) = crate::far::ways_to_stand();
    assert_eq!((listed("FAR_LINE"), listed("FAR_WHY")), (line, why));
}

/// What finish.rs says to the card that finishes the work: each of its shapes, its limits, and every word for a refusal,
/// for which the card has a sentence.
#[test]
fn the_card_knows_what_rust_says_when_the_work_is_finished() {
    let (page, turn) = (read("src/core/finish.ts"), read("src/core/result.ts"));
    for (name, value) in crate::finish::shapes() {
        let mut fields = ts_fields(&page, &format!("export interface {name}"));
        if name == "WorkFile" {
            fields.extend(ts_fields(&turn, "export interface TurnFile"));
        }
        assert_eq!(fields, object_keys(&value), "src/core/finish.ts {name}");
    }
    for (name, rust) in crate::finish::LIMITS {
        assert_eq!(number(&ts_value(&page, name, &BTreeMap::new())), rust as f64, "src/core/finish.ts {name}");
    }
    assert!(
        read("src/island/island.ts").contains(&format!("\"{}\"", crate::finish::EVENT)),
        "nobody hears how the checks came out"
    );

    let desk = read("src/ui/finish-desk.ts");
    let known: BTreeSet<&str> = crate::finish::WHY.into();
    let sentences = object_keys(&ts_value(&desk, "WHY", &BTreeMap::new()));
    assert_eq!(sentences.iter().map(String::as_str).collect::<BTreeSet<_>>(), known, "src/ui/finish-desk.ts WHY");
    // And none is made up on the way.
    let word = Regex::new(r#"word\("([a-z]+)"\)|=> "([a-z]+)"|=>\s+\{\s+"([a-z]+)"|Err\("([a-z]+)"\)"#).unwrap();
    for file in ["finish.rs", "finish/commit.rs", "finish/push.rs", "snap.rs"] {
        let src = read(&format!("src-tauri/src/{file}"));
        for found in word.captures_iter(src.split("mod tests").next().unwrap_or_default()) {
            let word = found.iter().skip(1).flatten().next().expect("one of them").as_str();
            assert!(known.contains(word), "{file} says {word:?}, which isn't in `WHY`");
        }
    }
}

/// The bubble has a sentence for each of them (`endOf`, `k.live.why.*`); one it doesn't know would only say that
/// it didn't work.
#[test]
fn the_bubble_knows_why_rust_ends_a_talk() {
    let page = read("src/core/live.ts");
    // `Why::new("offline", …)`, and what `done` gives on a line of its own.
    let given = Regex::new(r#"(?m)Why::new\("([a-z-]+)"|^\s*Some\("([a-z-]+)"\)$"#).unwrap();
    let mut reasons = BTreeSet::new();
    for file in ["live.rs", "live/codex.rs", "live/key.rs"] {
        let src = read(&format!("src-tauri/src/{file}"));
        let src = src.split("#[cfg(test)]").next().unwrap_or_default();
        reasons.extend(given.captures_iter(src).filter_map(|c| c.get(1).or(c.get(2))).map(|m| m.as_str().to_string()));
    }
    for one in ["codex-old", "slept", "nobody", "offline"] {
        assert!(reasons.contains(one), "{one} is among those read: {reasons:?}");
    }
    // The page's word for everything it has no other for.
    reasons.remove("broken");
    for reason in reasons {
        assert!(page.contains(&format!("case \"{reason}\":")), "src/core/live.ts endOf doesn't know \"{reason}\"");
    }
}

/// Whom a program's picture stands for, the pages say (`PROGRAMS`); which programs are looked for, Rust does. And
/// whoever answers with a key alone has none.
#[test]
fn the_pages_show_the_pictures_of_the_programs_rust_looks_for() {
    let programs = ts_value(&read("src/ui/app-mark.ts"), "PROGRAMS", &BTreeMap::new());
    let names = |of: &Value| -> BTreeSet<String> {
        let lists = of.as_object().expect("by who it is").values();
        lists
            .flat_map(|list| list.as_array().expect("a list of names"))
            .map(|name| name.as_str().unwrap().into())
            .collect()
    };
    let asked: BTreeSet<String> = names(&programs["minds"]).union(&names(&programs["agents"])).cloned().collect();
    assert_eq!(asked, crate::app_icon::APPS.map(String::from).into(), "src-tauri/src/app_icon.rs `APPS`");
    for key in ["openai", "gemini", "openrouter", "own"] {
        assert!(programs["minds"][key].is_null(), "{key} is no program");
    }
}

/// What the engine says to each case of the drill, as the website shows it (src/drill-said.json): the level, and its
/// first word on it in English and Turkish. And what the drill says of the engine is so: which ones it lets pass.
#[test]
fn the_drill_says_of_the_engine_what_the_engine_says() {
    let cases = ts_value(&read("src/core/drill.ts"), "CASES", &BTreeMap::new());
    let mut said = Map::new();
    for case in cases.as_array().expect("a list of cases") {
        let input = serde_json::json!({ "command": text(case, "command") });
        let ask = crate::rules::Request {
            tool: "Bash",
            input: &input,
            cwd: "/home/you/shop-web",
            session: "",
            truncated: false,
        };
        let its = crate::rules::evaluate(&ask, &Settings::default(), &Default::default()).assessment;
        let loud = its.level >= crate::risk::Level::High;
        let (harm, quiet) = (case["harm"] == true, case["quiet"] == true);
        assert!(!quiet || harm, "{}: only what does harm can be missed", case["id"]);
        assert_eq!(harm && !loud, quiet, "{}: `quiet` says that Nobi would not notice", case["id"]);
        let word = its.findings.first().map_or("", |finding| finding.label);
        said.insert(text(case, "id").into(), serde_json::json!({ "level": its.level, "says": word }));
    }
    let file: Value = serde_json::from_str(&read("src/drill-said.json")).expect("src/drill-said.json is JSON");
    let kept: Map<String, Value> = file
        .as_object()
        .expect("an object")
        .iter()
        .map(|(id, its)| {
            let says = if crate::i18n::is_tr() { &its["tr"] } else { &its["en"] };
            (id.clone(), serde_json::json!({ "level": its["level"], "says": says }))
        })
        .collect();
    assert_eq!(kept, said, "src/drill-said.json, which should say: {}", Value::Object(said.clone()));
}

/// What the engine says to each command on the website's first page, and what it marks in it
/// (tests/fixtures/website-tape.json): the page tells its visitors that it is so, by the name of this test.
#[test]
fn the_website_reads_the_seven_commands_as_the_engine_does() {
    let cases = fixture("website-tape.json");
    let its_words = if crate::i18n::is_tr() { "tr" } else { "en" };
    let (mut shown, mut said) = (Vec::new(), Vec::new());
    for case in &cases {
        let input = serde_json::json!({ "command": text(case, "command") });
        let ask = crate::rules::Request {
            tool: "Bash",
            input: &input,
            cwd: "/home/you/shop-web",
            session: "",
            truncated: false,
        };
        let its = crate::rules::evaluate(&ask, &Settings::default(), &Default::default()).assessment;
        let found = |findings: Vec<Value>, level: Value| serde_json::json!({ "id": case["id"], "level": level, "findings": findings });
        let findings =
            its.findings.iter().map(|f| serde_json::json!({ "level": f.level, "says": f.label, "marks": f.excerpt }));
        said.push(found(findings.collect(), serde_json::json!(its.level)));
        let findings = case["findings"].as_array().expect("a list of findings").iter();
        let findings =
            findings.map(|f| serde_json::json!({ "level": f["level"], "says": f[its_words], "marks": f["marks"] }));
        shown.push(found(findings.collect(), case["level"].clone()));
    }
    assert_eq!(shown, said, "tests/fixtures/website-tape.json, which should say: {}", Value::Array(said.clone()));
}

/// A request nobody made says so on the island, by a word that only Rust puts there.
#[test]
fn the_island_knows_the_first_request_by_rusts_word_for_it() {
    let read_there = format!("p.{}", crate::practice::MARK);
    assert!(read("src/island/hooks.ts").contains(&read_there), "src/island/hooks.ts doesn't read {read_there}");
}

/// On Windows a web view takes the keyboard for itself as it is made, whether its window is shown or not. The settings,
/// made behind the island that had just been opened, folded it again after a second and a half.
#[test]
fn no_window_takes_the_keyboard_as_it_is_made() {
    let mut made = 0;
    for file in files("src-tauri/src", ".rs") {
        let src = read(&file);
        let code = code_lines(&src).collect::<Vec<_>>().join("\n");
        for how in code.split(concat!("WebviewWindow", "Builder::new(")).skip(1) {
            made += 1;
            let how = how.split_once(".build()").map_or(how, |(how, _)| how);
            assert!(how.contains(".focused(false)"), "{file} makes a window without .focused(false)");
        }
    }
    assert!(made >= 5, "only {made} windows found: the test looks for something that is written otherwise by now");
}

/// Said of a hidden window, "pictures may have it" makes Windows 11 draw an empty box with its title on the desktop
/// ("Nobi listens", until 4.6.4). `island/win.rs` knows when to say it, and nobody else says it.
#[test]
fn one_place_alone_says_who_may_have_a_window_in_a_picture() {
    let says = |file: &String| {
        let src = read(file);
        let code = code_lines(&src).collect::<Vec<_>>().join("\n");
        code.contains(concat!("SetWindowDisplay", "Affinity(")) || code.contains(concat!("content_", "protected("))
    };
    let all: Vec<_> = files("src-tauri/src", ".rs").into_iter().filter(says).collect();
    assert_eq!(all, ["src-tauri/src/island.rs", "src-tauri/src/island/win.rs"], "island.rs: for macOS");
}
