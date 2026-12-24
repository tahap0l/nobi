//! A password in a letter, in the languages Nobi speaks: "Kapı şifresi: …", "Das Passwort lautet: …",
//! "비밀번호: …". `redact` knows what programs and their files call one; these are the words people have for it.
//! And in a sentence, without the sign: "my wifi password is …", "wifi şifresi …". There only what looks like one is
//! taken for it (`looks_like_one`), as people talk about passwords much more often than they tell one.
//! It is looked for only in what is given to the mascot, where a letter is likelier than a command.

use std::ops::Range;
use std::sync::LazyLock;

use regex::Regex;

use crate::redact::MASK;

/// The words: those that may stand inside a longer one, those that don't, and those for a code of figures.
fn names() -> [String; 3] {
    let mut kinds = [const { Vec::new() }; 3];
    let mut kind = 0;
    for line in include_str!("passwords.txt").lines() {
        if line.is_empty() {
            kind += 1;
        } else if !line.starts_with("//") {
            kinds[kind].push(line);
        }
    }
    kinds.map(|kind| kind.join("|"))
}

/// The word, bent, with at most two others behind it or something in brackets ("Passwort (Gast) lautet"), up to
/// the sign after which the password comes, there or on the next line.
static SAID: LazyLock<Regex> = LazyLock::new(|| {
    let bent = r"[\p{L}\p{M}'’-]{0,12}";
    let more = r"(?:[^\S\n]*\([^()\n]{0,40}\))?(?:[^\S\n]+[\p{L}\p{M}'’-]+){0,2}";
    let [names, alone, pin] = names();
    let word = format!(r"(?:{names}|(?:^|[^\p{{L}}])(?:{alone}|(?P<pin>{pin})))");
    Regex::new(&format!(r"(?i){word}{bent}{more}[^\S\n]*[:=：＝][^\S\n]*\n?[^\S\n]*")).expect("a pattern of our own")
});

/// The word by itself, bent, for a sentence. The short ones end there: "pink" and "clavel" are other words.
static NAMED: LazyLock<Regex> = LazyLock::new(|| {
    let [names, alone, pin] = names();
    let short = r"(?:['’-][\p{L}\p{M}]{1,12}|(?:i|im|in|imiz|iniz|e|у|ом|а|і)?\b)";
    let word = format!(r"(?:^|[^\p{{L}}])(?:(?P<alone>{alone})|(?P<pin>{pin})){short}");
    Regex::new(&format!(r"(?i)(?:(?P<name>{names})(?P<bent>[\p{{L}}\p{{M}}'’-]{{0,12}})|{word})"))
        .expect("a pattern of our own")
});

/// "is", as far as a language says so before the password; an arrow and a dash do in all of them.
const IS: &str =
    "is was to ist war lautet heißt heisst est était c'est c’est es era fue è e' e’ é foi luidt jest brzmi \
                  это был це був adalah ialah itu là şu şudur olarak → -> => – — -";
/// What may stand between that and the password.
const NOW: &str = "now still just currently jetzt noch ahora adesso ora agora maintenant nu teraz теперь сейчас зараз \
                   sekarang artık şimdi hâlâ";
/// Between its name and "is" there may be so many other words: "the password for the router at home is …".
const FAR: usize = 5;

/// Where in `line`, behind the name of a password, one is told. `bare`: it may follow at once, without an "is".
fn told(line: &str, bare: bool, pin: bool) -> Option<Range<usize>> {
    let is_in = |all: &str, word: &str| all.split_whitespace().any(|one| one == word.to_lowercase());
    let (mut before, mut last) = ("", "");
    for (n, word) in line.split_whitespace().take(FAR + 3).enumerate() {
        let follows = is_in(IS, last) || is_in(IS, before) && is_in(NOW, last);
        if follows || bare && n == 0 {
            if let Some(value) = looks_like_one(word, pin) {
                let begins = word.as_ptr() as usize - line.as_ptr() as usize;
                return Some(begins + value.start..begins + value.end);
            }
        }
        // Another sentence begins.
        if word.ends_with(['.', '!', '?', ';', '…']) {
            return None;
        }
        (before, last) = (last, word);
    }
    None
}

/// Turkish and the languages written in Cyrillic put it right behind its name: "şifrem …", "пароль …". "Şifreleme" and
/// "şifreli" are other words.
fn needs_no_is(name: &str, bent: &str) -> bool {
    let (name, bent) = (name.to_lowercase(), bent.to_lowercase());
    let other = ["li", "lı", "lem", "len", "let", "ley", "siz", "sız"].iter().any(|end| bent.starts_with(end));
    let turkish = name.starts_with('ş') || name == "parola" || name.ends_with("kodu");
    turkish && !other || name.starts_with(|c| ('а'..='я').contains(&c))
}

/// In Chinese, Japanese and Korean no gap is between the words: behind the name stands a "は", "是" or "는" at most, and
/// then letters of another script.
fn told_closely(rest: &str, pin: bool) -> Option<Range<usize>> {
    let small = rest.chars().take_while(|c| !c.is_ascii() && c.is_alphabetic()).take(4).map(char::len_utf8).sum();
    let begins = rest.len() - rest[small..].trim_start_matches(' ').len();
    let ends = rest[begins..].find(|c: char| !c.is_ascii_graphic()).map_or(rest.len(), |at| begins + at);
    looks_like_one(&rest[begins..ends], pin).map(|value| begins + value.start..begins + value.end)
}

/// Whether a word in a sentence is one: letters with figures or a sign among them, or six figures and more, for a PIN
/// four. What else has a figure in it is left alone (`OTHERWISE`).
fn looks_like_one(word: &str, pin: bool) -> Option<Range<usize>> {
    const AROUND: &str = "\"'“”„«»‘’`*(";
    const BEHIND: &str = ".,;:!?)…。、，";
    let inner = word.trim_start_matches(|c| AROUND.contains(c));
    let begins = word.len() - inner.len();
    let inner = inner.trim_end_matches(|c| AROUND.contains(c) || BEHIND.contains(c));
    let whole = begins..begins + inner.len();
    let figures = inner.chars().filter(char::is_ascii_digit).count();
    if figures == inner.len() {
        return (figures >= if pin { 4 } else { 6 }).then_some(whole);
    }
    // A place, a name in a program, an address or a file, or what was held back before.
    let is_file = |(_, end): (&str, &str)| end.len() > 1 && end.bytes().all(|b| b.is_ascii_alphabetic());
    let is_none = inner.starts_with(['~', '.', '$', '%', '<', '[', '#', '@', '-'])
        || inner.contains(['/', '\\', '{', '=', '•', '('])
        || is_address(inner)
        || inner.rsplit_once('.').is_some_and(is_file);
    if pin || is_none || inner.chars().count() < 5 || !inner.chars().any(char::is_alphabetic) {
        return None;
    }
    let mut signs = inner.char_indices().filter(|(_, c)| "!@#$%^&*+~?".contains(*c));
    let among = signs.any(|(at, _)| at > 0 && at + 1 < inner.len());
    (among || figures > 0 && !OTHERWISE.is_match(inner)).then_some(whole)
}

/// So much of something, a year with an ending, and what people name when they talk about passwords: "8-stellig",
/// "2026'da", "sha256", "windows11".
static OTHERWISE: LazyLock<Regex> = LazyLock::new(|| {
    let much = r"\d{1,3}[-'’.,–]?\p{L}[\p{L}\p{M}-]*|\d{4,}[-–]?(?:bits?|bytes?|[kmgt]b|px|ms|er|x|s)|\d+['’]\p{L}+";
    let known = "sha|md|aes|rsa|argon|pbkdf|base|utf|iso|din|en|rfc|cve|wpa|win|windows|office|ios|ipados|macos|android|\
                 ubuntu|debian|iphone|ipad|galaxy|pixel|xbox|ps|covid|gpt|chatgpt|python|java|http|ipv|fido|oauth|ed|x|v";
    let ending = r"[-_ ]?\d+[a-z]{0,2}(?:[-.:]\w+)*(?:['’]\p{L}+)?";
    Regex::new(&format!("(?i)^(?:{much}|(?:{known}){ending})$")).expect("a pattern of our own")
});

/// `text` with every such password replaced by `MASK`.
pub fn masked(text: &str) -> String {
    let text = &behind_a_sign(text);
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    for named in NAMED.captures_iter(text) {
        let of = |kind: &str| named.name(kind);
        let Some(name) = of("name").or(of("alone")).or(of("pin")) else { continue };
        let bent = of("bent").map_or("", |bent| bent.as_str());
        let pin = of("pin").is_some() || name.as_str() == "暗証番号";
        // Everything from there on is written without gaps.
        let close = name.as_str().chars().next_back().is_some_and(|c| c >= '\u{3040}');
        let begins = if close { name.end() } else { named.get(0).map_or(0, |all| all.end()) };
        let line = text[begins..].split('\n').next().unwrap_or_default();
        let value = if close { told_closely(line, pin) } else { told(line, needs_no_is(name.as_str(), bent), pin) };
        let Some(value) = value.filter(|_| begins >= at) else { continue };
        out.push_str(&text[at..begins + value.start]);
        out.push_str(MASK);
        at = begins + value.end;
    }
    out.push_str(&text[at..]);
    out
}

/// The same of those that stand behind a colon.
fn behind_a_sign(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    for said in SAID.captures_iter(text) {
        let begins = said.get(0).map_or(0, |all| all.end());
        let Some(value) = value(&text[begins..], said.name("pin").is_some()).filter(|_| begins >= at) else { continue };
        out.push_str(&text[at..begins + value.start]);
        out.push_str(MASK);
        at = begins + value.end;
    }
    out.push_str(&text[at..]);
    out
}

/// Where in `rest` the password is that it begins with; None: there is another thing.
fn value(rest: &str, pin: bool) -> Option<Range<usize>> {
    let line = rest.split(['\n', '\t']).next()?;
    let first = line.chars().next()?;
    let closing = match first {
        '"' | '\'' => Some(first),
        '“' => Some('”'),
        '„' => Some('“'),
        '«' => Some('»'),
        '「' => Some('」'),
        _ => None,
    };
    let after = first.len_utf8();
    if let Some(end) = closing.and_then(|closing| line[after..].find(closing)).filter(|end| *end > 0) {
        return Some(after..after + end);
    }
    let ends = |c: char| c.is_whitespace() || "。，、；！？）」』】<>".contains(c);
    let word = line.split(ends).next()?.trim_end_matches(['.', ',', ';', ':', '!', '?', ')', ']', '"', '\'']);
    // "Şifreniz için bağlantı: https://…", "Şifre: ______"
    if is_address(word) || word.chars().filter(|c| c.is_alphanumeric()).count() < 3 {
        return None;
    }
    if pin {
        return (word.chars().filter(char::is_ascii_digit).count() >= 3).then_some(0..word.len());
    }
    let joins = |c: char| c.is_alphabetic() || "-'’".contains(c);
    if !word.chars().all(joins) || word.chars().skip(1).any(char::is_uppercase) {
        return Some(0..word.len());
    }
    // Plain words are one, too, when nothing else stands there: "at least eight letters, please" is none.
    let words = line.trim_end().trim_end_matches(['.', '!', '。']);
    let few = words.split_whitespace().count() <= 4;
    (few && words.chars().all(|c| joins(c) || c.is_whitespace())).then_some(0..words.len())
}

fn is_address(word: &str) -> bool {
    let ends_like_one = |host: &str| {
        host.rsplit_once('.').is_some_and(|(_, end)| end.len() > 1 && end.bytes().all(|b| b.is_ascii_alphabetic()))
    };
    word.starts_with("http")
        || word.starts_with("www.")
        || word.split_once('@').is_some_and(|(_, host)| ends_like_one(host))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_password_is_known_by_its_name_in_every_language() {
        for (text, secret) in [
            ("Kapı şifresi: hunter2hunter2", "hunter2hunter2"),
            ("ŞİFRENİZ: Mavi-7", "Mavi-7"),
            ("Wi-Fi parolanız = kedi1234.", "kedi1234"),
            ("Kart PIN'i: 4711", "4711"),
            ("Bina giriş kodu: 1903#", "1903#"),
            ("Das Passwort lautet: Sommer2026!", "Sommer2026"),
            ("Kennwort (Gast): gast-99", "gast-99"),
            ("WLAN-Passwort:\nx7Kd92", "x7Kd92"),
            ("Le mot de passe est : tournesol", "tournesol"),
            ("Votre code d’accès : 88A21", "88A21"),
            ("Su contraseña: Sol_y_mar", "Sol_y_mar"),
            ("Clave: 5521", "5521"),
            ("A sua senha é: praia2026", "praia2026"),
            ("Kata sandi Anda: rahasia1", "rahasia1"),
            ("La password è: «mare blu»", "mare blu"),
            ("Codice di accesso: 90210", "90210"),
            ("Uw wachtwoord is: fiets-12", "fiets-12"),
            ("Passwort: P@ss.wort1", "P@ss.wort1"),
            ("Pincode: 0423", "0423"),
            ("Hasło: zielony_kot", "zielony_kot"),
            ("Ваш пароль: лето2026", "лето2026"),
            ("ПИН-код: 7788", "7788"),
            ("Код доступу: 31337", "31337"),
            ("Mật khẩu của bạn: hoa-sen9", "hoa-sen9"),
            ("パスワードは：sakura88。よろしく", "sakura88"),
            ("暗証番号: 1234", "1234"),
            ("비밀번호: mirae22", "mirae22"),
            ("登录密码：abc123，请勿外传", "abc123"),
            ("預設密碼是：qwe789", "qwe789"),
            ("password: „dört mavi at“", "dört mavi at"),
        ] {
            assert_eq!(masked(text), text.replace(secret, MASK), "{text}");
        }
    }

    #[test]
    fn plain_words_are_a_password_where_nothing_else_stands() {
        assert_eq!(masked("Parola: mavi at dört\nAdres: Moda"), format!("Parola: {MASK}\nAdres: Moda"));
        assert_eq!(masked("Şifre: papatya."), format!("Şifre: {MASK}."));
        assert_eq!(masked("Şifre: ab12cd ve kapı no: 7"), format!("Şifre: {MASK} ve kapı no: 7"));
    }

    #[test]
    fn a_password_is_told_in_a_sentence_too() {
        for (text, secret) in [
            ("my wifi password is kedi1234, is that good?", "kedi1234"),
            ("The password for the router at home is now \"Sommer!Sonne\".", "Sommer!Sonne"),
            ("change my password to hunter2hunter2 please", "hunter2hunter2"),
            ("is my pin is 4711 safe", "4711"),
            ("şifrem kedi1234", "kedi1234"),
            ("wifi şifresi kedi1234 güvenli mi?", "kedi1234"),
            ("ŞİFREMİZ Mavi-77", "Mavi-77"),
            ("yeni parolam 20261224 olsun", "20261224"),
            ("doğrulama kodu 482913", "482913"),
            ("şifre olarak kedi1234 kullanıyorum", "kedi1234"),
            ("mein Passwort ist Sommer2026!", "Sommer2026"),
            ("Das WLAN-Passwort lautet x7Kd92", "x7Kd92"),
            ("mon mot de passe est tournesol88", "tournesol88"),
            ("le code d’accès est 88A21", "88A21"),
            ("la contraseña del wifi es Sol_y_mar9", "Sol_y_mar9"),
            ("mi clave es luna2026", "luna2026"),
            ("a minha senha é praia2026", "praia2026"),
            ("la password è mare1blu", "mare1blu"),
            ("kata sandi wifi adalah rahasia1", "rahasia1"),
            ("mijn wachtwoord is fiets-12a", "fiets-12a"),
            ("hasło do wifi to kot1234", "kot1234"),
            ("мой пароль лето2026", "лето2026"),
            ("пароль від wifi це літо2026", "літо2026"),
            ("mật khẩu wifi là hoasen99", "hoasen99"),
            ("パスワードはsakura88です", "sakura88"),
            ("暗証番号は1234です", "1234"),
            ("와이파이 비밀번호는 mirae22 이에요", "mirae22"),
            ("登录密码是abc123吗", "abc123"),
            ("預設密碼qwe789", "qwe789"),
        ] {
            assert_eq!(masked(text), text.replace(secret, MASK), "{text}");
        }
    }

    /// People ask about passwords much more often than they tell one.
    #[test]
    fn a_sentence_about_passwords_stays_as_it_is() {
        let all = include_str!("sentences.txt");
        let told: Vec<_> = all.lines().filter(|line| !line.starts_with("//") && masked(line) != *line).collect();
        assert!(all.lines().count() > 100 && told.is_empty(), "{told:#?}");
    }

    #[test]
    fn a_letter_that_only_speaks_of_passwords_stays_as_it_is() {
        for text in [
            "Şifrenizi kimseyle paylaşmayın.",
            "Passwort: mindestens acht Zeichen, davon eine Zahl und ein Zeichen",
            "Şifre: ............",
            "PIN: ____",
            "Şifreniz için bağlantı: https://banka.example/yenile",
            "Passwort-Hilfe: hilfe@firma.example",
            "Mot de passe oublié ? Cliquez ici : www.exemple.example",
            "Spinnerei: 1200 Quadratmeter",
            "Pinned: tomorrow",
            "密码必须包含数字",
            "Parola:",
        ] {
            assert_eq!(masked(text), text);
        }
    }
}
