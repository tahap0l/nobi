//! Writes ears/silence.json: what every phrase of phrases.json and also.json is worth
//! to the model with nothing said at all. To be run again when a phrase or the model changes:
//!
//!     cargo run --release -p nobi-ears --example silence nobi-ears-1.bin > ears/silence.json

use std::collections::BTreeMap;

fn main() {
    let model = std::env::args().nth(1).expect("the model's file");
    let ears = nobi_ears::Ears::open(model.as_ref()).expect("the model opens");
    let read = |text: &str| -> BTreeMap<String, BTreeMap<String, Vec<String>>> {
        serde_json::from_str(text).expect("phrases")
    };
    let (said, mut also) = (read(nobi_ears::PHRASES), read(nobi_ears::ALSO));
    let mut out: BTreeMap<String, BTreeMap<String, [f64; 2]>> = BTreeMap::new();
    for (language, commands) in said {
        let others = also.remove(&language).unwrap_or_default();
        let list: Vec<(usize, String)> =
            commands.into_values().chain(others.into_values()).flatten().map(|phrase| (0, phrase)).collect();
        let worth = ears.silence(&language, &list).expect("scored").expect("a language the model has");
        let short = |v: f32| (f64::from(v) * 1000.0).round() / 1000.0;
        out.insert(
            language,
            list.into_iter().zip(worth).map(|((_, phrase), (a, b))| (phrase, [short(a), short(b)])).collect(),
        );
    }
    let lines: Vec<String> = out
        .iter()
        .map(|(language, phrases)| format!("  {:?}: {}", language, serde_json::to_string(phrases).expect("numbers")))
        .collect();
    println!("{{\n{}\n}}", lines.join(",\n"));
}
