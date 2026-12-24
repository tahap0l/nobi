//! What one currency is worth in another, for "100 $ in ₺" typed to the mascot.
//!
//! The rates of the day come from Frankfurter (frankfurter.dev), which gathers what central banks
//! publish. They are asked for when the user presses Enter on such a question, and by nothing else; the page
//! keeps them for a few hours (`src/core/rates.ts`). All of them come at once and the sum is done here, so
//! nobody learns which currency was wanted, or how much of it.

use std::collections::BTreeMap;
use std::time::Duration;

use serde::Deserialize;

use crate::log;

const FROM: &str = "https://api.frankfurter.dev/v2/rates?base=EUR";
const PATIENCE: Duration = Duration::from_secs(8);
/// Some two hundred short lines, with room to spare.
const MOST: usize = 256 * 1024;

/// By its code: what one euro is worth in it, and the day that was so ("2026-12-22").
pub type Rates = BTreeMap<String, (f64, String)>;

#[derive(Deserialize)]
struct Row {
    date: String,
    quote: String,
    rate: f64,
}

/// What Frankfurter answers: a list of rows, one per currency. None when it is something else.
fn read(answer: &[u8]) -> Option<Rates> {
    let day = |d: &str| d.len() == 10 && d.bytes().all(|b| b.is_ascii_digit() || b == b'-');
    let code = |c: &str| c.len() == 3 && c.bytes().all(|b| b.is_ascii_uppercase());
    let rows: Vec<Row> = serde_json::from_slice(answer).ok()?;
    let mut all: Rates = rows
        .into_iter()
        .filter(|r| r.rate.is_finite() && r.rate > 0.0 && code(&r.quote) && day(&r.date))
        .map(|r| (r.quote, (r.rate, r.date)))
        .collect();
    let latest = all.values().map(|(_, day)| day).max()?.clone();
    all.insert("EUR".into(), (1.0, latest));
    Some(all)
}

async fn fetch() -> Result<Rates, String> {
    let client = reqwest::Client::builder().timeout(PATIENCE).redirect(reqwest::redirect::Policy::none()).build();
    let asked = client.map_err(|e| e.to_string())?.get(FROM).send().await.map_err(|e| e.to_string())?;
    let answer = asked.error_for_status().map_err(|e| e.to_string())?.bytes().await.map_err(|e| e.to_string())?;
    (answer.len() <= MOST).then(|| read(&answer)).flatten().ok_or_else(|| "an answer it can't read".into())
}

/// None: they didn't come.
#[tauri::command]
pub async fn rates() -> Option<Rates> {
    fetch().await.map_err(|why| log::line(format!("the rates didn't come: {why}"))).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_rates_are_read_as_they_come() {
        let answer = br#"[
            {"date":"2026-12-21","base":"EUR","quote":"TRY","rate":57.91},
            {"date":"2026-12-22","base":"EUR","quote":"USD","rate":1.1553},
            {"date":"2026-12-22","base":"EUR","quote":"XXX","rate":0},
            {"date":"soon","base":"EUR","quote":"GBP","rate":0.87},
            {"date":"2026-12-22","base":"EUR","quote":"<b>","rate":1.0}
        ]"#;
        let rates = read(answer).unwrap();
        assert_eq!(rates.keys().map(String::as_str).collect::<Vec<_>>(), ["EUR", "TRY", "USD"]);
        assert_eq!(rates["TRY"], (57.91, "2026-12-21".to_string()), "each with the day it is of");
        assert_eq!(rates["EUR"], (1.0, "2026-12-22".to_string()));
        for bad in [&b"[]"[..], b"{}", b"<html>", br#"{"status":422,"message":"no"}"#] {
            assert!(read(bad).is_none(), "{}", String::from_utf8_lossy(bad));
        }
    }

    #[test]
    fn nothing_is_asked_that_says_what_the_user_wants() {
        assert_eq!(FROM.matches(['?', '&']).count(), 1, "all of them, always: {FROM}");
    }
}
