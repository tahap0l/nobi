//! A password in a letter, in the languages Nobi speaks: "Kapı şifresi: …", "Das Passwort lautet: …",
//! "비밀번호: …". `redact` knows what programs and their files call one; these are the words people have for it.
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

/// `text` with every such password replaced by `MASK`.
pub fn masked(text: &str) -> String {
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
