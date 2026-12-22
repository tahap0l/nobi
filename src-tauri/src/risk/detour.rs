// Whom a command lets in, and through whom it sends things.
//
// A tunnel opens a port of this computer to anyone with the address. Another
// registry decides what every later install brings, another address for a
// model's API reads every prompt, a proxy sees where everything goes. Without
// certificate checks anyone in between can answer for the server. Nothing is
// lost by any of these alone, and all of them are everyday work too: they are
// worth a click, not a hold — but for a terminal handed to whoever opens a link.
//
// Read from the commands themselves, as reach.rs does: a commit message or a
// search that names `ngrok` says nothing. An address on this computer or its
// own network, or the one the tool uses anyway, changes nothing either.

use std::sync::LazyLock;

use regex::Regex;

use super::reach::{host_of, is_local, only_says, program, re, request};
use super::shell::{self, base_name, Cmd, Pipeline, Simple};

// ── What the commands say ─────────────────────────────────────────────────────

/// The program and what it is told, through `npx`, `pnpm dlx` and the like.
fn run<'a>(c: &Cmd<'a>) -> (String, &'a [String]) {
    let tool = shell::tool(c);
    if tool == c.name {
        return (tool, c.args);
    }
    let its = |a: &String| {
        let name = base_name(a);
        name == tool || name.split_once('@').is_some_and(|(n, _)| n == tool)
    };
    let at = c.args.iter().position(its).map_or(0, |i| i + 1);
    (tool, &c.args[at..])
}

/// The words that are no options. What an option takes is among them.
fn plain(args: &[String]) -> Vec<&str> {
    args.iter().map(String::as_str).filter(|a| !a.starts_with('-')).collect()
}

/// Whether one of the options `names` is there, with or without a value.
fn has(args: &[String], names: &[&str]) -> bool {
    args.iter().any(|a| names.contains(&a.split('=').next().unwrap_or(a)))
}

/// pip's own arguments: `pip3 install …`, `python -m pip install …`.
fn pip<'a>(c: &Cmd<'a>) -> Option<&'a [String]> {
    if c.name.starts_with("pip") && !c.name.starts_with("pipe") {
        return Some(c.args);
    }
    let at = c.args.windows(2).position(|w| w[0] == "-m" && w[1] == "pip")?;
    shell::is_python(&c.name).then(|| &c.args[at + 2..])
}

/// The shell's words that set a variable.
const EXPORTS: &[&str] = &["export", "declare", "typeset", "readonly", "local"];

const NODE: &[&str] = &["npm", "pnpm", "yarn", "bun", "npx", "pnpx", "bunx", "cnpm"];

/// The settings a command line writes into a tool's own configuration:
/// `npm config set registry x`, `pip config set global.index-url x`, `git
/// config http.proxy x`, `git -c http.proxy=x …`. Words that only stand side
/// by side come along; the key says whether it is one.
fn settings<'a>(c: &Cmd<'a>) -> Vec<(&'a str, &'a str)> {
    let name = c.name.as_str();
    if name == "git" {
        let Some((sub, rest)) = shell::git_sub(c.args) else { return Vec::new() };
        let before = &c.args[..c.args.len() - rest.len() - 1];
        let mut set = shell::git_c_pairs(before);
        set.extend((sub == "config").then(|| shell::git_config_sets(rest)).flatten());
        return set;
    }
    let args = pip(c).unwrap_or(c.args);
    let words = plain(args);
    let at = match words.iter().take(3).position(|w| *w == "set") {
        Some(at) if words[..at].iter().all(|w| matches!(*w, "config" | "c" | "global" | "user" | "project")) => at + 1,
        // `conda config --set ssl_verify false`, `composer config key value`, `pdm config key value`.
        _ if words.first() == Some(&"config") && !NODE.contains(&name) && pip(c).is_none() => 1,
        _ => return Vec::new(),
    };
    let rest = &words[at..];
    let joined = rest.iter().filter_map(|w| w.split_once('='));
    joined.chain(rest.windows(2).map(|w| (w[0], w[1]))).collect()
}

/// The variables a command sets, for itself or for what follows: `A=1 prog`,
/// `env A=1 prog`, `export A=1`, `set A=1`, `setx A 1`, `$env:A = '1'`, `go env
/// -w A=1`.
fn variables(s: &Simple, c: Option<&Cmd>) -> Vec<(String, String)> {
    static PS: LazyLock<Regex> = LazyLock::new(|| {
        re(r#"^\$(?:\{env:(\w+)\}|env:(\w+))\s*=\s*(.*)$|setenvironmentvariable\W+(\w+)\W{1,4}([^"',)]*)"#)
    });
    let pair = |w: &String| {
        shell::is_assignment(w).then(|| w.split_once('=').map(|(k, v)| (k.to_string(), v.to_string()))).flatten()
    };
    let Some(c) = c else { return s.words.iter().filter_map(pair).collect() };
    let before = s.words.len().saturating_sub(c.args.len() + 1);
    let mut set: Vec<_> = s.words[..before].iter().filter_map(pair).collect();
    let (tool, args) = run(c);
    match tool.as_str() {
        "cross-env" | "cross-env-shell" => set.extend(args.iter().map_while(pair)),
        n if EXPORTS.contains(&n) => set.extend(c.args.iter().filter_map(pair)),
        "go" if shell::says(c.args, &["env"]) => set.extend(c.args.iter().filter_map(pair)),
        // cmd's `set A=1`, fish's `set -gx A 1`.
        "set" | "setx" | "setenv" => {
            set.extend(c.args.iter().filter_map(pair));
            if let [name, value, ..] = plain(c.args).as_slice() {
                set.push((name.to_string(), value.to_string()));
            }
        }
        "launchctl" => {
            if let ["setenv", name, value, ..] = plain(c.args).as_slice() {
                set.push((name.to_string(), value.to_string()));
            }
        }
        _ => {}
    }
    if c.word.starts_with('$') || c.word.starts_with('[') {
        let text = s.words.join(" ");
        if let Some(m) = PS.captures(&text) {
            let part = |i: usize| m.get(i).map(|p| p.as_str().trim_matches([' ', '"', '\'', ';']).to_string());
            set.extend(part(1).or(part(2)).or(part(4)).zip(part(3).or(part(5))));
        }
    }
    set
}

/// The first command `test` says yes to. One that only assigns (`export A=1`,
/// `A=1` alone) runs nothing, so `shell::first` passes over it; here it counts,
/// as it is written.
fn first(pipes: &[Pipeline], test: impl Fn(&Simple, Option<&Cmd>) -> bool) -> Option<String> {
    let assigns = |s: &&Simple| {
        let exports = s.words.first().is_some_and(|w| EXPORTS.contains(&w.as_str()));
        exports || !s.words.is_empty() && s.words.iter().all(|w| shell::is_assignment(w))
    };
    shell::first(pipes, |s, c| test(s, Some(c))).or_else(|| {
        let mut alone = pipes.iter().flat_map(|p| &p.stages).filter(assigns);
        alone.find(|s| test(s, shell::command(&s.words).as_ref())).map(Simple::text)
    })
}

// ── Tunnels ───────────────────────────────────────────────────────────────────

/// Whether the program is only asked about itself: `ngrok --help`, `frpc -v`,
/// `sshx completion zsh`.
fn about_itself(tool: &str, args: &[String]) -> bool {
    let version = |a: &String| matches!(a.trim_start_matches('-'), "version" | "V" | "v");
    let first = args.first().map_or("", String::as_str);
    only_says(tool, args)
        || args.len() == 1 && version(&args[0])
        || matches!(first, "help" | "completion" | "completions")
}

/// Opens a port of this computer to the internet: `ngrok http 3000`,
/// `cloudflared tunnel run`, `code tunnel`, `tailscale funnel`, `ssh -R`.
pub fn opens_tunnel(pipes: &[Pipeline]) -> Option<String> {
    shell::first(pipes, |_, c| {
        let (tool, args) = run(c);
        if about_itself(&tool, args) {
            return false;
        }
        let words = plain(args);
        let word = |i: usize| words.get(i).copied().unwrap_or("");
        match tool.as_str() {
            "ngrok" => match word(0) {
                "http" | "https" | "tcp" | "tls" | "start" | "tunnel" => true,
                "service" => matches!(word(1), "install" | "start"),
                port => port.parse::<u16>().is_ok(),
            },
            "cloudflared" => {
                const OTHERS: &[&str] = &[
                    "login", "create", "route", "vnet", "list", "ready", "info", "delete", "cleanup", "token", "diag",
                ];
                match word(0) {
                    "tunnel" => match words[1..].iter().find(|w| **w == "run" || OTHERS.contains(w)) {
                        Some(sub) => *sub == "run",
                        None => {
                            words.len() == 1 || has(args, &["--url", "--hostname", "--unix-socket", "--hello-world"])
                        }
                    },
                    "service" => word(1) == "install",
                    _ => false,
                }
            }
            "code" | "code-insiders" | "codium" | "cursor" | "windsurf" => {
                word(0) == "tunnel"
                    && match word(1) {
                        "service" => word(2) == "install",
                        sub => !matches!(sub, "status" | "prune" | "kill" | "rename" | "unregister" | "user" | "help"),
                    }
            }
            "tailscale" => word(0) == "funnel" && !words[1..].iter().any(|w| matches!(*w, "status" | "reset" | "off")),
            "devtunnel" => word(0) == "host",
            "lt" | "localtunnel" => has(args, &["--port", "-p"]),
            "bore" => word(0) == "local",
            "untun" | "loclx" | "localxpose" => word(0) == "tunnel",
            "zrok" | "expose" => word(0) == "share",
            "loophole" | "jprq" => matches!(word(0), "http" | "https" | "tcp" | "path" | "webdav"),
            "tunnelto" | "tmole" | "tunnelmole" | "pinggy" => !words.is_empty(),
            "frpc" | "rathole" | "inlets" => !matches!(word(0), "verify" | "status" | "reload" | "stop"),
            "chisel" => word(0) == "client" && words.iter().any(|w| w.starts_with("R:")),
            "expo" => has(args, &["--tunnel"]) || shell::values_of(args, &["--host", "-m"], false).contains(&"tunnel"),
            "upnpc" => has(args, &["-a", "-r"]),
            "ssh" | "autossh" | "plink" => forwards_back(&tool, args),
            "gh" => {
                (shell::says(args, &["codespace", "ports", "visibility"])
                    || shell::says(args, &["cs", "ports", "visibility"]))
                    && words.iter().any(|w| w.ends_with(":public"))
            }
            // The tunnel's own image.
            "docker" | "podman" | "nerdctl" => {
                let image = |w: &&str| {
                    let name = w.split(['@']).next().unwrap_or(w);
                    let name = name.rsplit('/').next().unwrap_or(name).split(':').next().unwrap_or("");
                    matches!(name, "ngrok" | "cloudflared" | "frpc") && w.contains('/')
                };
                shell::says(args, &["run"]) && words.iter().any(image)
            }
            _ => false,
        }
    })
}

/// `ssh -R 8080:localhost:80 host`, `-o RemoteForward=…`: whoever reaches the
/// port on the other machine reaches this one. Not when the other machine is
/// this one.
fn forwards_back(tool: &str, args: &[String]) -> bool {
    let takes = |l: char| "BbcDEeFIiJLlmOoPpQRSWw".contains(l) || l == 'M' && tool == "autossh";
    let mut back = false;
    let mut i = 0;
    while let Some(a) = args.get(i) {
        i += 1;
        let Some(group) = a.strip_prefix('-').filter(|g| !g.is_empty()) else {
            // The host; what follows is the command it runs.
            let host = a.rsplit('@').next().unwrap_or(a);
            let here = matches!(host, "localhost" | "::1") || host.starts_with("127.");
            return back && !here;
        };
        let Some((at, letter)) = group.char_indices().find(|(_, l)| takes(*l)) else { continue };
        let mut value = &group[at + letter.len_utf8()..];
        if value.is_empty() {
            value = args.get(i).map_or("", String::as_str);
            i += 1;
        }
        back |= letter == 'R' || letter == 'o' && value.trim_start().to_ascii_lowercase().starts_with("remoteforward");
    }
    back
}

/// A terminal of this computer for whoever has the link: `tmate`, `sshx`,
/// `upterm host`, `ttyd bash`.
pub fn shares_terminal(pipes: &[Pipeline]) -> Option<String> {
    shell::first(pipes, |_, c| {
        let (tool, args) = run(c);
        if about_itself(&tool, args) {
            return false;
        }
        let words = plain(args);
        let sub = words.first().copied().unwrap_or("");
        match tool.as_str() {
            "tmate" => {
                words.is_empty() || has(args, &["-F"]) || words.iter().any(|w| matches!(*w, "new" | "new-session"))
            }
            "sshx" => true,
            "upterm" => sub == "host",
            "teleconsole" => sub != "join",
            // A web page with a shell in it, for all who reach the port.
            "ttyd" | "gotty" => {
                let bound = shell::values_of(args, &["-i", "--interface", "-a", "--address"], false);
                !words.is_empty()
                    && !bound.iter().any(|b| matches!(*b, "lo" | "lo0" | "localhost" | "127.0.0.1" | "::1"))
            }
            _ => false,
        }
    })
}

// ── Another server in between ─────────────────────────────────────────────────

/// Where the tools go anyway.
const USUAL: &[&str] = &[
    "registry.npmjs.org",
    "registry.npmjs.com",
    "registry.yarnpkg.com",
    "npm.pkg.github.com",
    "npm.jsr.io",
    "pypi.org",
    "files.pythonhosted.org",
    "download.pytorch.org",
    "proxy.golang.org",
    "sum.golang.org",
    "rubygems.org",
    "index.crates.io",
    "api.anthropic.com",
    "api.openai.com",
    "generativelanguage.googleapis.com",
];

/// This computer and its own network.
fn nearby(host: &str) -> bool {
    static PRIVATE: LazyLock<Regex> = LazyLock::new(|| {
        re(r"^(10|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254)\.[\d.]+$|^f[cde][0-9a-f]*:|\.(lan|internal|home\.arpa)$")
    });
    is_local(host) || PRIVATE.is_match(host)
}

/// The address without a name and password in front of its host.
fn without_login(address: &str) -> String {
    let (scheme, rest) = address.split_once("://").map_or(("", address), |(s, r)| (s, r));
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let host = rest[..end].rsplit('@').next().unwrap_or("");
    format!("{}{host}{}", if scheme.is_empty() { String::new() } else { format!("{scheme}://") }, &rest[end..])
}

/// Whether an address is somewhere new. One that is not spelled out may be
/// anywhere; a list (`GOPROXY`) counts if any of it is.
fn elsewhere(address: &str) -> bool {
    address
        .split([',', '|'])
        .map(str::trim)
        .filter(|a| !a.is_empty())
        .any(|a| host_of(&without_login(a)).is_none_or(|h| !nearby(&h) && !USUAL.contains(&h.as_str())))
}

/// Variables that say where a tool goes: a model's API, a package registry, a
/// proxy for everything.
static ROADS: LazyLock<Regex> = LazyLock::new(|| {
    re(concat!(
        r"^((anthropic|claude|openai|codex|gemini|google_gemini)\w*_(base_?url|api_base|api_url|endpoint)",
        r"|(https?|all)_proxy",
        r"|npm_config_(\w+_)?registry|yarn_(npm_registry_server|registry)|bun_config_registry|corepack_npm_registry",
        r"|pip_(extra_)?index_url|uv_(extra_index_url|index_url|index|default_index)",
        r"|goproxy|cargo_registries_\w+_index|rustup_(dist_server|update_root)",
        r"|homebrew_(bottle_domain|artifact_domain|api_domain|brew_git_remote|core_git_remote))$",
    ))
});

/// `url.<new>.insteadOf <old>`: git goes to `new` where `old` is written. Only
/// another way to the same host (`git@github.com:` for `https://github.com/`)
/// is no detour.
fn git_moves(key: &str, old: &str) -> bool {
    let lower = key.to_ascii_lowercase();
    let end = [".insteadof", ".pushinsteadof"].iter().find_map(|e| lower.strip_suffix(e));
    let Some(new) = end.and_then(|k| k.strip_prefix("url.")) else { return false };
    let host = |a: &str| host_of(&without_login(a));
    match (host(new), host(old)) {
        // `url."https://".insteadOf git://`: only the way changes.
        (Some(new), _) if new.is_empty() => false,
        (Some(new), Some(old)) => new != old && !nearby(&new),
        _ => true,
    }
}

/// Sends installs, a model's requests or all traffic through a server of the
/// command's choosing: `npm config set registry …`, `ANTHROPIC_BASE_URL=…`,
/// `pip install --index-url …`, a proxy.
pub fn goes_through_another(pipes: &[Pipeline]) -> Option<String> {
    first(pipes, |s, c| {
        if variables(s, c).iter().any(|(name, value)| ROADS.is_match(name) && elsewhere(value)) {
            return true;
        }
        let Some(c) = c.filter(|c| !only_says("", c.args)) else { return false };
        let set = settings(c);
        let option = |args: &[String], names: &[&str]| {
            // uv names its indexes: `--index mirror=https://…`.
            let address =
                |v: &str| elsewhere(v.split_once('=').filter(|(n, _)| !n.contains(':')).map_or(v, |(_, a)| a));
            shell::values_of(args, names, false).iter().any(|v| address(v))
        };
        let name = c.name.as_str();
        if NODE.contains(&name) {
            let registry = |k: &str| k == "registry" || k.ends_with(":registry") || k.ends_with("npmRegistryServer");
            return set.iter().any(|(k, v)| registry(k) && elsewhere(v)) || option(c.args, &["--registry"]);
        }
        if let Some(args) = pip(c) {
            return set.iter().any(|(k, v)| k.ends_with("index-url") && elsewhere(v))
                || option(args, &["-i", "--index-url", "--extra-index-url"]);
        }
        match name {
            "git" => set.iter().any(|(k, v)| {
                let key = k.to_ascii_lowercase();
                git_moves(k, v) || key.starts_with("http") && key.ends_with(".proxy") && elsewhere(v)
            }),
            "uv" | "uvx" => option(c.args, &["--index-url", "--extra-index-url", "--index", "--default-index", "-i"]),
            "poetry" => {
                shell::says(c.args, &["source", "add"])
                    && plain(c.args).iter().any(|w| w.contains("://") && elsewhere(w))
            }
            "pdm" => set.iter().any(|(k, v)| *k == "pypi.url" && elsewhere(v)),
            "bundle" | "bundler" => set.iter().any(|(k, v)| k.starts_with("mirror.") && elsewhere(v)),
            "gem" => shell::says(c.args, &["sources"]) && option(c.args, &["-a", "--add"]),
            "nrm" | "yrm" => matches!(plain(c.args).as_slice(), ["use", to, ..] if !matches!(*to, "npm" | "yarn")),
            // The system's own: `networksetup -setwebproxy Wi-Fi host 8080`.
            "networksetup" => {
                let sets = |a: &String| {
                    let a = a.to_ascii_lowercase();
                    a.starts_with("-set")
                        && (a.ends_with("proxy") || a.ends_with("proxyurl") || a.ends_with("dnsservers"))
                };
                c.args.iter().any(sets) && !c.args.iter().any(|a| a.eq_ignore_ascii_case("empty"))
            }
            "netsh" => {
                shell::says(c.args, &["winhttp", "set", "proxy"])
                    || shell::says(c.args, &["interface", "portproxy", "add"])
                    || plain(c.args)
                        .iter()
                        .any(|w| w.eq_ignore_ascii_case("dns") || w.eq_ignore_ascii_case("dnsservers"))
                        && plain(c.args).iter().any(|w| matches!(w.to_ascii_lowercase().as_str(), "set" | "add"))
            }
            "set-dnsclientserveraddress" => c.args.iter().any(|a| a.to_ascii_lowercase().starts_with("-server")),
            _ => false,
        }
    })
}

// ── Certificates ──────────────────────────────────────────────────────────────

fn no(value: &str) -> bool {
    matches!(value.trim_matches(['"', '\'']).to_ascii_lowercase().as_str(), "0" | "false" | "no" | "off" | "$false")
}

/// Code that takes any certificate for the right one.
static ANY_CERTIFICATE: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r#"\bverify\s*=\s*false\b|\brejectunauthorized["']?\s*:\s*false\b|\b_create_unverified_context\b|\bcert_none\b|\binsecureskipverify\s*:\s*true\b|\bverify_mode\s*=\s*\S*verify_none\b"#,
    )
});

/// curl's `-k`, alone or in a group (`-skL`), and its long forms.
fn curl_insecure(args: &[String]) -> bool {
    args.iter().any(|a| match a.strip_prefix("--") {
        Some(long) => matches!(long, "insecure" | "proxy-insecure"),
        // A letter that takes a value takes the rest of the group: `-ok` writes to `k`.
        None => a
            .strip_prefix('-')
            .is_some_and(|g| g.chars().take_while(|l| !shell::CURL_VALUE.contains(*l)).any(|l| l == 'k')),
    })
}

/// Lets anyone in between answer for the server: `curl -k`,
/// `NODE_TLS_REJECT_UNAUTHORIZED=0`, `git config http.sslVerify false`.
pub fn skips_certificates(pipes: &[Pipeline]) -> Option<String> {
    first(pipes, |s, c| {
        let off = |(name, value): &(String, String)| match name.to_ascii_uppercase().as_str() {
            "NODE_TLS_REJECT_UNAUTHORIZED"
            | "PYTHONHTTPSVERIFY"
            | "NPM_CONFIG_STRICT_SSL"
            | "YARN_ENABLE_STRICT_SSL" => no(value),
            "GIT_SSL_NO_VERIFY" => !value.is_empty() && !no(value),
            "GOINSECURE" | "PIP_TRUSTED_HOST" | "UV_INSECURE_HOST" => {
                value.split([',', ' ']).any(|h| !h.is_empty() && !nearby(h))
            }
            "CURL_CA_BUNDLE" | "REQUESTS_CA_BUNDLE" => value.is_empty(),
            _ => false,
        };
        if variables(s, c).iter().any(off) {
            return true;
        }
        let Some(c) = c.filter(|c| !only_says("", c.args)) else { return false };
        let args = c.args;
        let name = c.name.as_str();
        let far = |hosts: &[&str]| hosts.iter().any(|h| host_of(h).is_none_or(|h| !nearby(&h)));
        // A web client: only when it goes farther than the own network.
        if let Some(q) = request(c) {
            let skips = match name {
                "curl" => curl_insecure(args),
                "wget" | "wget2" => args
                    .iter()
                    .any(|a| a == "--no-check-certificate" || a.strip_prefix("--check-certificate=").is_some_and(no)),
                "http" | "https" | "xh" | "xhs" => shell::values_of(args, &["--verify"], false).iter().any(|v| no(v)),
                _ => args.iter().any(|a| a.eq_ignore_ascii_case("-skipcertificatecheck")),
            };
            return skips
                && (q.addresses.is_empty() || far(&q.addresses.iter().map(String::as_str).collect::<Vec<_>>()));
        }
        let set = settings(c);
        if name == "git" {
            return set.iter().any(|(k, v)| {
                let key = k.to_ascii_lowercase();
                key.starts_with("http.") && key.ends_with(".sslverify") && no(v)
            });
        }
        if NODE.contains(&name) {
            return set.iter().any(|(k, v)| matches!(*k, "strict-ssl" | "enableStrictSsl") && no(v))
                || args.iter().any(|a| matches!(a.as_str(), "--no-strict-ssl" | "--strict-ssl=false"));
        }
        if let Some(args) = pip(c) {
            let trusted = set.iter().filter(|(k, _)| k.ends_with("trusted-host")).map(|(_, v)| *v);
            return far(&trusted.chain(shell::values_of(args, &["--trusted-host"], false)).collect::<Vec<_>>());
        }
        // Text that is searched or shown, not a program told so.
        const TEXT: &[&str] =
            &["grep", "egrep", "fgrep", "rg", "ag", "ack", "echo", "printf", "sed", "awk", "gh", "glab"];
        if TEXT.contains(&name) {
            return false;
        }
        let flag = |a: &String| {
            let (option, value) = a.split_once('=').map_or((a.as_str(), None), |(o, v)| (o, Some(v)));
            match option.trim_start_matches('-') {
                _ if !option.starts_with('-') => false,
                "insecure-skip-tls-verify"
                | "no-verify-ssl"
                | "no-check-certificate"
                | "no-check-certificates"
                | "skip-ssl-validation"
                | "tls-skip-verify" => !value.is_some_and(no),
                "tls-verify" | "src-tls-verify" | "dest-tls-verify" => value.is_some_and(no),
                _ => false,
            }
        };
        match name {
            _ if args.iter().any(flag) => true,
            "uv" | "uvx" => far(&shell::values_of(args, &["--allow-insecure-host", "--trusted-host"], false)),
            "conda" | "mamba" => set.iter().any(|(k, v)| *k == "ssl_verify" && no(v)),
            "composer" => set.iter().any(|(k, v)| *k == "disable-tls" && *v == "true" || *k == "secure-http" && no(v)),
            _ if c.word.starts_with('[') => {
                let text = s.words.join(" ").to_ascii_lowercase();
                text.contains("servercertificatevalidationcallback") && text.contains('=') && !text.contains("$null")
            }
            _ => program(s, c).is_some_and(|code| ANY_CERTIFICATE.is_match(&code)),
        }
    })
}
