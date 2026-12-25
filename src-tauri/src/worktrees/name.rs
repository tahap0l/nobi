//! What a work tree is called: after what its agent is to do, in letters that every program takes in a path.

/// Room for a name: on the island it stands beside its project's. On Windows a path has 260 characters, too, and all of
/// the project's own folders come after this.
const ROOM: usize = 24;

/// Words that say nothing about a task, as `letters` writes them. Two languages are enough: elsewhere a name is only a
/// little longer.
const SMALL: &[&str] = &[
    "a", "an", "and", "are", "at", "be", "can", "could", "for", "hey", "hi", "i", "in", "is", "it", "let", "lets",
    "me", "my", "of", "on", "our", "please", "so", "that", "the", "there", "this", "to", "us", "we", "with", "would",
    "you", "your", "acaba", "ama", "bana", "ben", "bir", "bu", "da", "de", "icin", "ile", "lutfen", "mi", "ne", "o",
    "olan", "su", "ve", "ya",
];

/// Names Windows keeps for itself, whatever follows them.
const TAKEN: &[&str] = &["aux", "con", "nul", "prn"];

/// Russian and Ukrainian, as people write them in Latin letters.
const CYRILLIC: &[(char, &str)] = &[
    ('а', "a"),
    ('б', "b"),
    ('в', "v"),
    ('г', "g"),
    ('ґ', "g"),
    ('д', "d"),
    ('е', "e"),
    ('ё', "e"),
    ('є', "ye"),
    ('ж', "zh"),
    ('з', "z"),
    ('и', "i"),
    ('і', "i"),
    ('ї', "yi"),
    ('й', "y"),
    ('к', "k"),
    ('л', "l"),
    ('м', "m"),
    ('н', "n"),
    ('о', "o"),
    ('п', "p"),
    ('р', "r"),
    ('с', "s"),
    ('т', "t"),
    ('у', "u"),
    ('ф', "f"),
    ('х', "kh"),
    ('ц', "ts"),
    ('ч', "ch"),
    ('ш', "sh"),
    ('щ', "shch"),
    ('ъ', ""),
    ('ы', "y"),
    ('ь', ""),
    ('э', "e"),
    ('ю', "yu"),
    ('я', "ya"),
];

/// A name for `task`: "Fix the login bug in the cart" → `fix-login-bug-cart`. Its first line says what it is about,
/// unless that is a single word ("Cart:"). `else_by` where nothing in it can be written this way, as in Chinese.
pub fn of(task: &str, else_by: &str) -> String {
    // A key in the message has no business in the name of a branch.
    let task = crate::redact::redact(task);
    let words = |line: &str| -> Vec<String> {
        line.split_whitespace().map(|word| letters(last_part(word))).filter(|word| !word.is_empty()).collect()
    };
    let telling = |all: &[String]| -> Vec<String> {
        all.iter().filter(|word| !SMALL.contains(&word.as_str())).cloned().collect()
    };
    let mut all = Vec::new();
    for line in task.lines() {
        all.extend(words(line));
        if telling(&all).len() > 1 {
            break;
        }
    }
    let some = telling(&all);
    let words = if some.is_empty() { all } else { some };
    let mut name = String::new();
    for word in words.iter().flat_map(|word| word.split('-')) {
        let word: String = word.chars().take(ROOM).collect();
        let longer = if name.is_empty() { word } else { format!("{name}-{word}") };
        if longer.len() > ROOM {
            break;
        }
        name = longer;
    }
    let name = name.trim_matches('-');
    if name.is_empty() {
        else_by.to_string()
    } else if TAKEN.contains(&name) {
        format!("{name}-{else_by}")
    } else {
        name.to_string()
    }
}

/// The nth try at a name nobody else has: `fix-login-bug`, `fix-login-bug-2`.
pub fn numbered(name: &str, n: u32) -> String {
    if n < 2 {
        name.to_string()
    } else {
        format!("{name}-{n}")
    }
}

/// Of a path or an address its end alone: `cart.ts` of `src/core/cart.ts`, and `issues/12` of
/// `https://github.com/ada/shop/issues/12`, as a number by itself says nothing.
fn last_part(word: &str) -> &str {
    let word = word.trim_end_matches(['/', '\\', '.', ',', ';', ':', '!', '?', ')', '"', '\'', '`', '>']);
    let slash = |text: &str| text.rfind(['/', '\\']).map_or(0, |at| at + 1);
    let last = slash(word);
    if last > 1 && word[last..].bytes().all(|b| b.is_ascii_digit()) {
        return &word[slash(&word[..last - 1])..];
    }
    &word[last..]
}

/// Small Latin letters and digits, and a dash for each run of anything else but an apostrophe: `don't` is one word.
fn letters(word: &str) -> String {
    let mut out = String::new();
    for c in crate::audit::fold(word).chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if let Some((_, latin)) = CYRILLIC.iter().find(|(cyrillic, _)| *cyrillic == c) {
            out.push_str(latin);
        } else {
            match c {
                '\'' | '’' => {}
                'ß' => out.push_str("ss"),
                'æ' => out.push_str("ae"),
                'œ' => out.push_str("oe"),
                'þ' => out.push_str("th"),
                'ð' => out.push('d'),
                _ if !out.is_empty() && !out.ends_with('-') => out.push('-'),
                _ => {}
            }
        }
    }
    out.truncate(out.trim_end_matches('-').len());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// As much of a name as there is room for, in whole words.
    fn fitting(name: &str) -> String {
        let mut out = String::new();
        for word in name.split('-') {
            let longer = if out.is_empty() { word.to_string() } else { format!("{out}-{word}") };
            if longer.len() > ROOM {
                break;
            }
            out = longer;
        }
        out
    }

    #[test]
    fn a_work_tree_is_called_after_its_task() {
        for (task, name) in [
            ("Fix the login bug in the cart", "fix-login-bug-cart"),
            ("  Please add tests for src/core/cart.ts!\n\nThey fail on CI.", "add-tests-cart-ts"),
            ("Hi,\nthe login is broken", "login-broken"),
            ("Cart:\nthe total is wrong", "cart-total-wrong"),
            ("Sepetteki hatayı düzelt lütfen", "sepetteki-hatayi-duzelt"),
            ("Überprüfe die Größe des Menüs", "uberprufe-die-grosse-des-menus"),
            ("Sửa lỗi đăng nhập", "sua-loi-dang-nhap"),
            ("Исправь ошибку входа", "isprav-oshibku-vkhoda"),
            ("Don't log the user's e-mail", "dont-log-users-e-mail"),
            ("https://github.com/ada/shop/issues/12", "issues-12"),
            ("Look at https://github.com/ada/shop/pull/12/ again", "look-pull-12-again"),
            ("/init", "init"),
            ("--dangerously-skip-permissions", "dangerously-skip-permissions"),
            ("$(rm -rf ~) `id` %PATH% \"x\" ; & | \\", "rm-rf-id-path-x"),
            ("../../etc/passwd", "passwd"),
            ("is it the one", "one"),
            ("to be", "to-be"),
        ] {
            assert_eq!(of(task, "codex"), fitting(name), "{task}");
        }
    }

    #[test]
    fn a_task_that_cannot_be_written_so_goes_by_its_agent() {
        for task in ["", "  \n", "修复登录页面的错误", "ログインのバグを直して", "…", "!!!"] {
            assert_eq!(of(task, "codex"), "codex", "{task}");
        }
        assert_eq!(of("修复 login 页面", "codex"), "login", "but for what is in Latin letters");
        assert_eq!(of("CON", "codex"), "con-codex", "Windows has no file of that name");
    }

    #[test]
    fn a_name_fits_everywhere_and_holds_no_key() {
        let long = of(&"extraordinarily ".repeat(20), "codex");
        assert!(long.len() <= ROOM && !long.ends_with('-'), "{long}");
        let one = of(&"x".repeat(500), "codex");
        assert_eq!(one.len(), ROOM);
        let key = of("use sk-ant-api03-AAAAbbbbCCCCddddEEEEffffGGGGhhhhIIIIjjjjKKKKllll-MMMMnnnnOOOO here", "codex");
        assert!(!key.contains("aaaa") && !key.contains("mmmm"), "{key}");
        assert_eq!((numbered("cart", 1), numbered("cart", 3)), ("cart".into(), "cart-3".into()));
        for name in [long, one, key] {
            assert!(name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-'), "{name}");
            assert!(!name.starts_with('-'), "{name}");
        }
    }
}
