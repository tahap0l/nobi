//! How many tests passed, failed and were left out, by the last lines test runners print.
//!
//! Only numbers come of it: no line of the output goes any further. It is what a runner says of itself, read with no more
//! than that in mind: a runner nobody knows here has no numbers, never zeros. The app reads its own runs with the same
//! file (`src-tauri/src/checks.rs`).

/// What a run came to.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Counts {
    pub passed: u32,
    pub failed: u32,
    pub skipped: u32,
}

impl Counts {
    fn add(self, other: Self) -> Self {
        Self {
            passed: self.passed.saturating_add(other.passed),
            failed: self.failed.saturating_add(other.failed),
            skipped: self.skipped.saturating_add(other.skipped),
        }
    }
}

/// A summary stands at the end: so much of a text is looked through, in bytes.
const END: usize = 256 * 1024;
/// A longer line is no summary.
const LONG: usize = 300;

/// The numbers in what a test run printed. None where no runner known here says any.
pub fn read(text: &str) -> Option<Counts> {
    let mut from = text.len().saturating_sub(END);
    while !text.is_char_boundary(from) {
        from += 1;
    }
    // Runners that print one summary for each part of a project are added up, of the others the last one counts.
    let (mut added, mut last): (Option<Counts>, Option<Counts>) = (None, None);
    let mut listed = Listed::default();
    let mut ran = None;
    for line in text[from..].lines() {
        if line.len() > LONG {
            continue;
        }
        let line = plain(line);
        if let Some(one) = part(line.trim_end()) {
            added = Some(added.unwrap_or_default().add(one));
        } else if let Some(one) = whole(line.trim()) {
            last = Some(one);
        } else if let Some(n) = line.trim().strip_prefix("Ran ").and_then(|rest| leading(rest, " test")) {
            // Python's unittest: how many there were, and on the next line but one what came of them.
            ran = Some(n);
        } else if let Some(n) = ran {
            if let Some(one) = unittest(line.trim(), n) {
                added = Some(added.unwrap_or_default().add(one));
                ran = None;
            }
        } else {
            listed.take(line.trim());
        }
    }
    added.or(last).or_else(|| listed.counts())
}

/// A line without what colours it, and without the mark some runners put before it.
fn plain(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        if c != '\u{1b}' {
            out.push(c);
            continue;
        }
        // `ESC [ … letter`.
        if chars.next() == Some('[') {
            for c in chars.by_ref() {
                if c.is_ascii_alphabetic() {
                    break;
                }
            }
        }
    }
    out
}

/// The number `text` begins with, when `then` follows it.
fn leading(text: &str, then: &str) -> Option<u32> {
    let end = text.find(|c: char| !c.is_ascii_digit())?;
    text[end..].starts_with(then).then(|| text[..end].parse().ok())?
}

/// "3 failed, 10 passed" and "3 failed | 10 passed": what stands behind each number, and nothing else in between.
fn pairs<'a>(text: &'a str, between: &[char]) -> Option<Vec<(u32, &'a str)>> {
    text.split(between)
        .map(str::trim)
        .filter(|one| !one.is_empty())
        .map(|one| {
            let (n, what) = one.split_once(' ')?;
            Some((n.parse().ok()?, what.trim()))
        })
        .collect()
}

/// "Failed: 0, Passed: 12": the other way round.
fn named(text: &str) -> Option<Vec<(u32, &str)>> {
    text.split(',')
        .map(str::trim)
        .filter(|one| !one.is_empty())
        .map(|one| {
            let (what, n) = one.split_once(':')?;
            Some((n.trim().trim_end_matches('.').parse().ok()?, what.trim()))
        })
        .collect()
}

/// Adds up what each word means. None when a word is none of them, or none says that anything ran.
fn sum(pairs: &[(u32, &str)]) -> Option<Counts> {
    let mut all = Counts::default();
    let mut known = false;
    for (n, what) in pairs {
        let into = match what.to_ascii_lowercase().as_str() {
            "passed" | "pass" | "passing" | "xpassed" | "flaky" => &mut all.passed,
            "failed" | "fail" | "failing" | "failure" | "failures" | "error" | "errors" => &mut all.failed,
            "skipped" | "ignored" | "pending" | "todo" | "xfailed" | "deselected" | "skip" | "did not run"
            | "incomplete" | "risky" => &mut all.skipped,
            "total" | "measured" | "filtered out" | "warning" | "warnings" | "rerun" | "tests" | "assertions"
            | "expect() calls" | "timed out" | "subtests passed" => continue,
            _ => return None,
        };
        known = true;
        *into = into.saturating_add(*n);
    }
    known.then_some(all)
}

/// One of several summaries of a run.
fn part(line: &str) -> Option<Counts> {
    // cargo test, one for each crate and file: "test result: ok. 5 passed; 0 failed; 1 ignored; …; finished in 0.1s".
    if let Some(rest) = line.trim().strip_prefix("test result: ") {
        let (_, rest) = rest.split_once(". ")?;
        let rest = rest.split("; finished in").next()?;
        return sum(&pairs(rest, &[';'])?);
    }
    // dotnet test, one for each project: "Passed!  - Failed: 0, Passed: 12, Skipped: 0, Total: 12, Duration: 3 ms - a.dll".
    if let Some(rest) = line.trim().strip_prefix("Passed!").or_else(|| line.trim().strip_prefix("Failed!")) {
        let rest = rest.trim_start().strip_prefix('-')?.split(", Duration").next()?;
        return sum(&named(rest)?);
    }
    None
}

/// The one summary of a run.
fn whole(line: &str) -> Option<Counts> {
    // Jest: "Tests:       1 failed, 2 skipped, 14 passed, 17 total".
    if let Some(rest) = line.strip_prefix("Tests:") {
        // PHPUnit: "Tests: 12, Assertions: 30, Failures: 1, Skipped: 2."
        if let Some((all, rest)) = rest.trim().split_once(", Assertions:") {
            let rest = rest.split_once(',').map_or("", |(_, rest)| rest);
            return of_all(all.trim().parse().ok()?, sum(&named(rest)?).unwrap_or_default());
        }
        return sum(&pairs(rest, &[','])?);
    }
    // Vitest: "Tests  1 failed | 13 passed | 2 skipped (16)".
    if let Some(rest) = line.strip_prefix("Tests  ") {
        return sum(&pairs(rest.split(" (").next()?, &['|'])?);
    }
    // cargo nextest: "Summary [   1.2s] 100 tests run: 98 passed (1 slow), 2 failed, 3 skipped".
    if let Some((_, rest)) = line.strip_prefix("Summary [").and_then(|rest| rest.split_once("run:")) {
        let mut out = String::new();
        let mut inside = false;
        for c in rest.chars() {
            inside |= c == '(';
            if !inside {
                out.push(c);
            }
            inside &= c != ')';
        }
        return sum(&pairs(&out, &[','])?);
    }
    // PHPUnit, when all is well: "OK (12 tests, 30 assertions)".
    if let Some(rest) = line.strip_prefix("OK (") {
        return of_all(leading(rest, " test")?, Counts::default());
    }
    // Maven: "Tests run: 12, Failures: 1, Errors: 0, Skipped: 2", with a mark before it or not. Each class has one of its
    // own, with its time behind it.
    let bare = line.trim_start_matches("[INFO] ").trim_start_matches("[ERROR] ").trim_start_matches("[WARNING] ");
    if let Some(rest) = bare.strip_prefix("Tests run:") {
        if rest.contains("Time elapsed") {
            return None;
        }
        let (all, rest) = rest.split_once(',')?;
        return of_all(all.trim().parse().ok()?, sum(&named(rest)?).unwrap_or_default());
    }
    // Swift: "Executed 12 tests, with 1 failure (0 unexpected) in 0.01 (0.01) seconds".
    if let Some(rest) = line.strip_prefix("Executed ") {
        let all = leading(rest, " test")?;
        let (_, failed) = rest.split_once(" with ")?;
        let failed = failed.rsplit_once(" and ").map_or(failed, |(_, failed)| failed);
        return of_all(all, Counts { failed: leading(failed, " failure")?, ..Counts::default() });
    }
    // Deno: "ok | 12 passed | 0 failed | 1 ignored (3ms)".
    if let Some(rest) = line.strip_prefix("ok | ").or_else(|| line.strip_prefix("FAILED | ")) {
        // "12 passed (3 steps)" has a bracket of its own.
        let parts = rest.split('|').map(|one| one.split(" (").next().unwrap_or_default());
        return sum(&pairs(&parts.collect::<Vec<_>>().join("|"), &['|'])?);
    }
    // RSpec: "12 examples, 1 failure, 2 pending". Gradle: "12 tests completed, 1 failed, 2 skipped".
    for all_of in [" examples, ", " example, ", " tests completed, ", " test completed, "] {
        if let Some((all, rest)) = line.split_once(all_of) {
            return of_all(all.parse().ok()?, sum(&pairs(rest, &[','])?)?);
        }
    }
    // pytest: "=== 3 failed, 10 passed, 1 warning in 0.12s ===", or the same without the marks.
    let bare = line.trim_matches('=').trim();
    if let Some((rest, _)) = bare.rsplit_once(" in ").filter(|(_, time)| time.starts_with(|c: char| c.is_ascii_digit()))
    {
        if rest == "no tests ran" {
            return Some(Counts::default());
        }
        return sum(&pairs(rest, &[','])?);
    }
    None
}

/// Of so many, those that neither failed nor were left out passed.
fn of_all(all: u32, but: Counts) -> Option<Counts> {
    Some(Counts { passed: all.saturating_sub(but.failed).saturating_sub(but.skipped), ..but })
}

/// The line under "Ran 12 tests in 0.003s": "OK", "OK (skipped=2)", "FAILED (failures=1, errors=1, skipped=2)".
fn unittest(line: &str, all: u32) -> Option<Counts> {
    let rest = line.strip_prefix("OK").or_else(|| line.strip_prefix("FAILED"))?.trim();
    let mut but = Counts::default();
    let inside = rest.trim_start_matches('(').trim_end_matches(')');
    for one in inside.split(',').map(str::trim).filter(|one| !one.is_empty()) {
        let (what, n) = one.split_once('=')?;
        let n: u32 = n.parse().ok()?;
        match what {
            "failures" | "errors" | "unexpected successes" => but.failed += n,
            "skipped" | "expected failures" => but.skipped += n,
            _ => return None,
        }
    }
    of_all(all, but)
}

/// Runners that give each number a line of its own, and Go, which has none and is counted by its tests.
#[derive(Default)]
struct Listed {
    passed: Option<u32>,
    failed: Option<u32>,
    skipped: Option<u32>,
    go: Option<Counts>,
}

impl Listed {
    fn take(&mut self, line: &str) {
        // node --test: "# pass 14", or "ℹ pass 14".
        if let Some(rest) = line.strip_prefix("# ").or_else(|| line.strip_prefix("\u{2139} ")) {
            let Some((what, n)) = rest.split_once(' ') else { return };
            let Ok(n) = n.trim().parse::<u32>() else { return };
            match what {
                "pass" => self.passed = Some(n),
                "fail" => self.failed = Some(n),
                "skipped" => self.skipped = Some(n),
                "todo" => self.skipped = Some(self.skipped.unwrap_or(0).saturating_add(n)),
                _ => {}
            }
            return;
        }
        // go test -v: "--- PASS: TestAdds (0.00s)".
        if let Some(rest) = line.strip_prefix("--- ") {
            let mut go = self.go.unwrap_or_default();
            match rest.split(':').next() {
                Some("PASS") => go.passed += 1,
                Some("FAIL") => go.failed += 1,
                Some("SKIP") => go.skipped += 1,
                _ => return,
            }
            self.go = Some(go);
            return;
        }
        // Mocha: "14 passing (23ms)". Playwright: "12 passed (3.2s)". Bun: "12 pass".
        let bare = line.split(" (").next().unwrap_or_default();
        let Some((n, what)) = bare.split_once(' ') else { return };
        let Ok(n) = n.parse::<u32>() else { return };
        match what {
            "passing" | "passed" | "pass" => self.passed = Some(n),
            "failing" | "failed" | "fail" => self.failed = Some(n),
            "pending" | "skipped" | "skip" => self.skipped = Some(n),
            _ => {}
        }
    }

    fn counts(&self) -> Option<Counts> {
        if self.passed.is_none() && self.failed.is_none() {
            return self.go;
        }
        let of = |n: Option<u32>| n.unwrap_or(0);
        Some(Counts { passed: of(self.passed), failed: of(self.failed), skipped: of(self.skipped) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn of(text: &str) -> Option<(u32, u32, u32)> {
        read(text).map(|c| (c.passed, c.failed, c.skipped))
    }

    #[test]
    fn each_runner_s_last_words_are_read() {
        for (said, counts) in [
            ("running 2 tests\ntest a ... ok\n\ntest result: ok. 242 passed; 0 failed; 3 ignored; 0 measured; 10 filtered out; finished in 1.20s\n\nrunning 0 tests\n\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n", (243, 0, 3)),
            ("test result: FAILED. 5 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.10s", (5, 2, 0)),
            ("     Summary [   1.234s] 100 tests run: 98 passed (1 slow, 2 flaky), 2 failed, 3 skipped", (98, 2, 3)),
            ("Test Suites: 1 failed, 3 passed, 4 total\nTests:       1 failed, 2 skipped, 1 todo, 14 passed, 18 total\nSnapshots:   0 total\nTime:        1.2 s", (14, 1, 3)),
            (" Test Files  1 failed | 3 passed (4)\n      Tests  1 failed | 13 passed | 2 skipped (16)\n   Duration  1.20s", (13, 1, 2)),
            ("\u{1b}[2m      Tests \u{1b}[22m \u{1b}[1m\u{1b}[32m14 passed\u{1b}[39m\u{1b}[22m\u{1b}[90m (14)\u{1b}[39m\r\n", (14, 0, 0)),
            ("===== 3 failed, 10 passed, 2 skipped, 1 xfailed, 4 warnings in 0.12s =====", (10, 3, 3)),
            ("10 passed in 0.12s", (10, 0, 0)),
            ("=== 1 error in 0.40s ===", (0, 1, 0)),
            ("=== no tests ran in 0.01s ===", (0, 0, 0)),
            ("# tests 1532\n# suites 0\n# pass 1523\n# fail 1\n# cancelled 0\n# skipped 0\n# todo 8\n# duration_ms 12", (1523, 1, 8)),
            ("\u{2139} tests 5\n\u{2139} pass 5\n\u{2139} fail 0\n\u{2139} skipped 0\n\u{2139} todo 0", (5, 0, 0)),
            ("  14 passing (23ms)\n  2 pending\n  1 failing\n\n  1) adds up:", (14, 1, 2)),
            ("  1 failed\n    [chromium] › a.spec.ts\n  2 skipped\n  12 passed (3.2s)", (12, 1, 2)),
            (" 12 pass\n 0 fail\n 30 expect() calls\nRan 12 tests across 3 files. [120.00ms]", (12, 0, 0)),
            ("=== RUN   TestA\n--- PASS: TestA (0.00s)\n--- FAIL: TestB (0.01s)\n--- SKIP: TestC (0.00s)\nFAIL\nexit status 1\nFAIL\tx/y\t0.004s", (1, 1, 1)),
            ("Passed!  - Failed:     0, Passed:    12, Skipped:     1, Total:    13, Duration: 30 ms - a.dll (net8.0)\nFailed!  - Failed:     2, Passed:     3, Skipped:     0, Total:     5, Duration: 9 ms - b.dll (net8.0)", (15, 2, 1)),
            ("OK (12 tests, 30 assertions)", (12, 0, 0)),
            ("FAILURES!\nTests: 12, Assertions: 30, Failures: 1, Errors: 1, Skipped: 2.", (8, 2, 2)),
            ("12 examples, 1 failure, 2 pending", (9, 1, 2)),
            ("[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.1 s - in a.B\n[INFO] Results:\n[ERROR] Tests run: 12, Failures: 1, Errors: 1, Skipped: 2\n", (8, 2, 2)),
            ("12 tests completed, 1 failed, 2 skipped", (9, 1, 2)),
            ("Executed 12 tests, with 1 failure (0 unexpected) in 0.01 (0.01) seconds", (11, 1, 0)),
            ("Executed 12 tests, with 2 tests skipped and 1 failure (0 unexpected) in 0.01 (0.01) seconds", (11, 1, 0)),
            ("ok | 12 passed (3 steps) | 0 failed | 1 ignored (3ms)", (12, 0, 1)),
            ("Ran 12 tests in 0.003s\n\nFAILED (failures=1, errors=1, skipped=2)", (8, 2, 2)),
            ("Ran 0 tests in 0.000s\n\nOK", (0, 0, 0)),
        ] {
            assert_eq!(of(said), Some(counts), "{said}");
        }
    }

    #[test]
    fn what_only_looks_like_a_summary_has_no_numbers() {
        for said in [
            "",
            "done",
            "14 files changed, 3 insertions(+)",
            "Tests: see below",
            "3 failed attempts to connect in 5 minutes",
            "it said: 12 passed; 0 failed",
            "test result: maybe",
            "added 12 packages in 3s",
            "Ran 12 tests in 0.1s",
            "OK (all good)",
            "Executed the plan, with care",
            "ok  \tx/y\t0.012s",
            "\u{1b}[",
            "\u{1b}",
            "Tests:",
            "=",
            "99999999999999999999 passed in 1s",
        ] {
            assert_eq!(of(said), None, "{said}");
        }
    }

    #[test]
    fn a_long_output_is_read_from_its_end_and_nothing_is_too_odd_for_it() {
        let long = format!("{}\n14 passed in 1.0s\n", "ş".repeat(400_000));
        assert_eq!(of(&long), Some((14, 0, 0)));
        assert_eq!(of(&format!("14 passed in 1.0s\n{}", "ş\n".repeat(200_000))), None, "said long before the end");
        for odd in [
            "test result: ok",
            "test result: ok. ",
            "Passed!",
            "Passed! -",
            "Tests run:",
            "Tests run: ,",
            "Summary [run:",
            "--- ",
            "# ",
            " (",
            "Tests: , Assertions:",
        ] {
            let _ = of(odd);
        }
    }
}
