//! "Is there a newer Nobi?" — asked only when the user clicks the button in
//! Settings → About. One request to GitHub's releases API for this repository,
//! carrying nothing about this computer or this install (not even the running
//! version: the comparison happens here). Nothing is downloaded or installed;
//! the answer is a version number and the button that opens the releases page.

use serde::{Deserialize, Serialize};

const LATEST: &str = "https://api.github.com/repos/tahap0l/nobi/releases/latest";
/// The page the user is sent to. Fixed: never an address from the answer.
const RELEASES: &str = "https://github.com/tahap0l/nobi/releases/latest";

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    /// "newer", "current" or "unreachable".
    status: &'static str,
    /// The latest release's version (`4.1.0`), when GitHub answered with one.
    latest: Option<String>,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
}

/// `4.1.0` or `v4.1.0` as numbers. Anything else (a pre-release suffix, a
/// fourth part, text) is not a version this compares.
fn version(text: &str) -> Option<(u64, u64, u64)> {
    let mut parts = text.strip_prefix('v').unwrap_or(text).split('.');
    let mut next = || {
        let part = parts.next()?;
        (!part.is_empty() && part.len() <= 6 && part.bytes().all(|b| b.is_ascii_digit())).then(|| part.parse().ok())?
    };
    let v = (next()?, next()?, next()?);
    parts.next().is_none().then_some(v)
}

/// What to say about the release tagged `tag` to an install running `current`.
fn compare(current: &str, tag: &str) -> UpdateCheck {
    match (version(current), version(tag)) {
        (Some(mine), Some(theirs)) => UpdateCheck {
            status: if theirs > mine { "newer" } else { "current" },
            latest: Some(format!("{}.{}.{}", theirs.0, theirs.1, theirs.2)),
        },
        _ => UpdateCheck { status: "unreachable", latest: None },
    }
}

async fn latest_tag() -> Option<String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Nobi")
        .build()
        .ok()?;
    let response = client
        .get(LATEST)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;
    Some(response.json::<Release>().await.ok()?.tag_name)
}

#[tauri::command]
pub async fn update_check() -> UpdateCheck {
    match latest_tag().await {
        Some(tag) => compare(env!("CARGO_PKG_VERSION"), &tag),
        None => UpdateCheck { status: "unreachable", latest: None },
    }
}

/// Opens the releases page in the browser.
#[tauri::command]
pub fn update_open() -> bool {
    crate::sys::open_url(RELEASES)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(current: &str, tag: &str) -> (&'static str, Option<String>) {
        let c = compare(current, tag);
        (c.status, c.latest)
    }

    #[test]
    fn a_higher_release_is_newer_and_nothing_else_is() {
        assert_eq!(said("4.0.0", "v4.1.0"), ("newer", Some("4.1.0".into())));
        assert_eq!(said("4.9.0", "v4.10.0"), ("newer", Some("4.10.0".into())));
        assert_eq!(said("4.1.0", "v4.1.0"), ("current", Some("4.1.0".into())));
        // A build ahead of the last release is not told to go back.
        assert_eq!(said("4.2.0", "v4.1.9"), ("current", Some("4.1.9".into())));
    }

    #[test]
    fn a_tag_that_is_not_a_version_says_nothing() {
        for tag in ["", "latest", "v4.1", "v4.1.0-beta.1", "v4.1.0.1", "v4.-1.0", "v4.1.99999999999999999999"] {
            assert_eq!(said("4.0.0", tag), ("unreachable", None), "{tag}");
        }
    }

    #[test]
    fn the_running_version_is_one_this_can_compare() {
        assert!(version(env!("CARGO_PKG_VERSION")).is_some());
    }

    #[test]
    fn both_addresses_are_this_repository_over_https() {
        assert!(LATEST.starts_with("https://api.github.com/repos/tahap0l/nobi/"));
        assert!(RELEASES.starts_with("https://github.com/tahap0l/nobi/"));
    }
}
