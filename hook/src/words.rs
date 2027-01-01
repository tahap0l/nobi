//! What the app says about a call, put in each agent's own words.
//!
//! An agent runs much without asking: in Claude Code's auto mode, from an allow
//! list, or, as OpenCode does, by default. So before a call, after it and as a
//! turn ends, the relay gives the app a moment to say a word, and prints what the
//! agent understands of it. Nobi closed, nothing to say, or no word in time, and
//! nothing is printed: the agent goes on as it would have.
//!
//! The app's words, one JSON object a line (`behavior`):
//!
//! * `ask`: the agent is to ask the user itself, whatever its mode.
//! * `deny`: with a `message` for the agent; `stop` also ends its turn where a hook can.
//! * `allow`: said only to an agent whose one hook decides the request (Copilot CLI).
//! * `wait`: the app needs `ms` more to find out.
//! * `hold`: the island asks on this very connection, for `ms` at most. The word
//!   after it is the answer.
//! * anything else: go on.
//!
//! After a call and at the end of a turn the word is what the user told the agent
//! from the island: `context`, a message, or `stop`. After a call there may be a `note`
//! as well, Nobi's own words about its result.
//!
//! Which of these words an agent takes, and how it wants to hear them, is in its row in
//! `table.rs`.

use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::table::{self, Allow, Ask, Deny, End, Halt, Row, Tell};
use crate::{clean_message, pre_tool_use_json, APPROVED, DEFAULT_ASK, DEFAULT_DENY, STOPPED};

/// How long the app gets for its first word on a call that is about to run. It
/// takes a few milliseconds; this is for a busy computer.
const FIRST_WORD: Duration = Duration::from_secs(3);
/// The same after a call and as a turn ends, where nothing depends on it.
const AFTERWORD: Duration = Duration::from_millis(1_500);
/// The most an app that asks for longer gets: it is looking a package up.
const LONGEST_WAIT: Duration = Duration::from_secs(8);
/// Longest message of the user's passed on: Claude Code takes 10,000 characters
/// from a hook, and puts what is longer in a file.
const MAX_TOLD: usize = 9_500;

/// Whether the app gets a word in. `asks`: this event is a request already, and
/// is answered as one.
pub fn wanted(provider: &str, event: &str, asks: bool) -> bool {
    !asks && table::row(provider).hears(event)
}

/// What to print for the word the app says over `rx`, waited for since `started`.
pub fn listen(rx: &mpsc::Receiver<String>, started: Instant, provider: &str, event: &str) -> Option<String> {
    let row = table::row(provider);
    if event != "PreToolUse" {
        let word = serde_json::from_str::<Value>(&rx.recv_timeout(AFTERWORD).ok()?).ok()?;
        return if event == "Stop" { as_it_ends(row, &word) } else { after(row, event, &word) };
    }
    let mut patience = FIRST_WORD;
    let mut unanswered = None;
    // A word, one after more time, one after the hold: there is never a fifth.
    for _ in 0..4 {
        let Ok(line) = rx.recv_timeout(patience) else { break };
        let word = serde_json::from_str::<Value>(&line).ok()?;
        let ms = word.get("ms").and_then(Value::as_u64).map(Duration::from_millis);
        match word.get("behavior").and_then(Value::as_str).unwrap_or_default() {
            "wait" => patience = ms.unwrap_or_default().min(LONGEST_WAIT),
            "hold" => {
                patience = row.patience.saturating_sub(started.elapsed()).min(ms.unwrap_or(row.patience));
                // The app went away meanwhile: the agent asks, where it can.
                unanswered = ask(row, &word);
            }
            "ask" => return ask(row, &word),
            "deny" => return deny(row, &word),
            "allow" => return allow(row),
            _ => return None,
        }
    }
    unanswered
}

fn stops(word: &Value) -> bool {
    word.get("stop").and_then(Value::as_bool) == Some(true)
}

/// Has the agent ask the user, with the reason it shows.
fn ask(row: &Row, word: &Value) -> Option<String> {
    let why = clean_message(word.get("message"), DEFAULT_ASK);
    let out = match row.ask {
        Ask::Claude => json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "ask",
                "permissionDecisionReason": why
            }
        }),
        Ask::Gemini => json!({ "decision": "ask", "reason": why, "systemMessage": why }),
        Ask::Decision(ask) => json!({ "decision": ask, "reason": why }),
        // Said only to one that can (`nobi_can_ask`).
        Ask::Plugin => json!({ "behavior": "ask", "message": why }),
        Ask::No => return None,
    };
    Some(out.to_string())
}

/// Refuses the call, and ends the turn where the word says so and a hook can.
fn deny(row: &Row, word: &Value) -> Option<String> {
    let why = clean_message(word.get("message"), DEFAULT_DENY);
    let out = match row.deny {
        Deny::Claude => return pre_tool_use_json(&word.to_string()),
        Deny::Plain => json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": why
            }
        }),
        Deny::Gemini if stops(word) => {
            json!({ "decision": "deny", "reason": why, "continue": false, "stopReason": why })
        }
        Deny::Gemini => json!({ "decision": "deny", "reason": why }),
        Deny::Copilot => json!({ "behavior": "deny", "message": why, "interrupt": stops(word) }),
        Deny::Decision(no) => json!({ "decision": no, "reason": why }),
        Deny::Plugin => json!({ "behavior": "deny", "message": why, "stop": stops(word) }),
        Deny::No => return None,
    };
    Some(out.to_string())
}

/// Copilot CLI's one hook decides the request, and that of some others spares them their own question.
/// For the others there is nothing to say; whatever they would ask, they still do.
fn allow(row: &Row) -> Option<String> {
    let out = match row.allow {
        Allow::Copilot => json!({ "behavior": "allow" }),
        Allow::Claude => json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "allow",
                "permissionDecisionReason": APPROVED
            }
        }),
        Allow::Decision => json!({ "decision": "allow", "reason": APPROVED }),
        Allow::No => return None,
    };
    Some(out.to_string())
}

/// What the user wrote to the agent (`context`), or Nobi has to say (`note`), for the
/// model to read.
fn told(word: &Value, key: &str) -> Option<String> {
    let text = word.get(key).and_then(Value::as_str).map(str::trim).filter(|t| !t.is_empty())?;
    Some(text.chars().take(MAX_TOLD).collect())
}

/// After a call: a message beside its result, or the end of the turn.
fn after(row: &Row, event: &str, word: &Value) -> Option<String> {
    let stop = stops(word).then(|| clean_message(word.get("message"), STOPPED));
    let (message, note) = (told(word, "context"), told(word, "note"));
    if row.tell == Tell::Plugin {
        // The message becomes the user's next prompt; the note belongs to the result.
        return (stop.is_some() || message.is_some() || note.is_some())
            .then(|| json!({ "stop": stop.is_some(), "context": message, "note": note }).to_string());
    }
    if let Some(why) = stop {
        let out = match row.halt {
            Halt::Claude => json!({ "continue": false, "stopReason": why }),
            Halt::Antigravity => json!({ "terminationBehavior": "terminate" }),
            Halt::No => return None,
        };
        return Some(out.to_string());
    }
    let text = match (note, message) {
        (Some(note), Some(message)) => format!("{note}\n\n{message}"),
        (note, message) => note.or(message)?,
    };
    let out = match row.tell {
        Tell::Hook(name) => json!({
            "hookSpecificOutput": { "hookEventName": name.unwrap_or(event), "additionalContext": text }
        }),
        Tell::Bare => json!({ "additionalContext": text }),
        Tell::Vibe => json!({ "hook_specific_output": { "additional_context": text } }),
        Tell::Crush => json!({ "context": text }),
        Tell::Kimi if event != "PostToolUse" => return None,
        Tell::Kimi => json!({ "hookSpecificOutput": { "hookEventName": event, "appendToolOutput": text } }),
        Tell::Antigravity => json!({ "injectSteps": [{ "userMessage": text }] }),
        Tell::Plugin | Tell::No => return None,
    };
    Some(out.to_string())
}

/// As a turn ends: a message has the agent go on with it.
fn as_it_ends(row: &Row, word: &Value) -> Option<String> {
    let text = told(word, "context")?;
    let out = match row.end {
        End::Claude => json!({ "hookSpecificOutput": { "hookEventName": "Stop", "additionalContext": text } }),
        End::Decision(no) => json!({ "decision": no, "reason": text }),
        End::Kimi => json!({
            "hookSpecificOutput": {
                "hookEventName": "Stop",
                "permissionDecision": "deny",
                "permissionDecisionReason": text
            }
        }),
        End::Plugin => json!({ "context": text }),
        End::No => return None,
    };
    Some(out.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What is printed when the app says `lines` and then hangs up.
    fn heard(provider: &str, event: &str, lines: &[&str]) -> Option<Value> {
        let (tx, rx) = mpsc::channel();
        for line in lines {
            tx.send((*line).to_string()).unwrap();
        }
        drop(tx);
        listen(&rx, Instant::now(), provider, event).map(|out| serde_json::from_str(&out).unwrap())
    }

    const AGENTS: [&str; 6] = ["claude", "codex", "qwen", "gemini", "copilot", "opencode"];

    #[test]
    fn a_call_can_be_asked_about_or_refused_in_the_agents_own_words() {
        let asked = heard("claude", "PreToolUse", &[r#"{"behavior":"ask","message":"Nobi: HIGH"}"#]).unwrap();
        assert_eq!(asked["hookSpecificOutput"]["permissionDecision"], "ask");
        assert_eq!(asked["hookSpecificOutput"]["permissionDecisionReason"], "Nobi: HIGH");
        assert_eq!(asked["hookSpecificOutput"]["hookEventName"], "PreToolUse");
        // It only ever adds a question: nothing in it lets anything through.
        assert!(asked["hookSpecificOutput"].get("updatedInput").is_none() && asked.get("continue").is_none());
        assert_eq!(heard("qwen", "PreToolUse", &[r#"{"behavior":"ask","message":"Nobi: HIGH"}"#]), Some(asked));
        let bare = heard("claude", "PreToolUse", &[r#"{"behavior":"ask"}"#]).unwrap();
        assert!(!bare["hookSpecificOutput"]["permissionDecisionReason"].as_str().unwrap().is_empty());
        let gemini = heard("gemini", "PreToolUse", &[r#"{"behavior":"ask","message":"Nobi: HIGH"}"#]).unwrap();
        assert_eq!((gemini["decision"].as_str(), gemini["systemMessage"].as_str()), (Some("ask"), Some("Nobi: HIGH")));
        let opencode = json!({ "behavior": "ask", "message": "Nobi: HIGH" });
        assert_eq!(heard("opencode", "PreToolUse", &[r#"{"behavior":"ask","message":"Nobi: HIGH"}"#]), Some(opencode));
        for silent in ["codex", "copilot"] {
            assert_eq!(heard(silent, "PreToolUse", &[r#"{"behavior":"ask"}"#]), None, "{silent}");
        }

        let no = r#"{"behavior":"deny","message":"Not here."}"#;
        for own in ["claude", "codex", "qwen"] {
            let denied = heard(own, "PreToolUse", &[no]).unwrap();
            assert_eq!(denied["hookSpecificOutput"]["permissionDecision"], "deny", "{own}");
            assert_eq!(denied["hookSpecificOutput"]["permissionDecisionReason"], "Not here.", "{own}");
            assert!(denied.get("continue").is_none(), "{own}");
        }
        assert_eq!(heard("gemini", "PreToolUse", &[no]), Some(json!({ "decision": "deny", "reason": "Not here." })));
        let copilot = json!({ "behavior": "deny", "message": "Not here.", "interrupt": false });
        assert_eq!(heard("copilot", "PreToolUse", &[no]), Some(copilot));
        let opencode = json!({ "behavior": "deny", "message": "Not here.", "stop": false });
        assert_eq!(heard("opencode", "PreToolUse", &[no]), Some(opencode));
    }

    #[test]
    fn a_stop_ends_the_turn_only_where_a_hook_can() {
        let stop = r#"{"behavior":"deny","message":"Stopped by the user.","stop":true}"#;
        for hard in ["claude", "gemini"] {
            let said = heard(hard, "PreToolUse", &[stop]).unwrap();
            assert_eq!(said["continue"], false, "{hard}");
            assert_eq!(said["stopReason"], "Stopped by the user.", "{hard}");
        }
        // Codex runs the call when `continue` stands beside the deny.
        for soft in ["codex", "qwen"] {
            let said = heard(soft, "PreToolUse", &[stop]).unwrap();
            assert_eq!(said["hookSpecificOutput"]["permissionDecision"], "deny", "{soft}");
            assert!(said.get("continue").is_none(), "{soft}");
        }
        assert_eq!(heard("copilot", "PreToolUse", &[stop]).unwrap()["interrupt"], true);
        assert_eq!(heard("opencode", "PreToolUse", &[stop]).unwrap()["stop"], true);

        let after = r#"{"stop":true,"message":"Stopped by the user."}"#;
        for hard in ["claude", "qwen", "gemini"] {
            let said = json!({ "continue": false, "stopReason": "Stopped by the user." });
            assert_eq!(heard(hard, "PostToolUse", &[after]), Some(said), "{hard}");
        }
        for soft in ["codex", "copilot"] {
            assert_eq!(heard(soft, "PostToolUse", &[after]), None, "{soft}");
        }
        assert_eq!(heard("opencode", "PostToolUse", &[after]).unwrap()["stop"], true);
    }

    #[test]
    fn a_message_reaches_the_agent_after_a_call_and_as_its_turn_ends() {
        let note = r#"{"context":"  Use the pnpm lockfile.  "}"#;
        for wrapped in ["claude", "codex", "qwen"] {
            for event in ["PostToolUse", "PostToolUseFailure"] {
                let said = heard(wrapped, event, &[note]).unwrap();
                assert_eq!(said["hookSpecificOutput"]["hookEventName"], event, "{wrapped}");
                assert_eq!(said["hookSpecificOutput"]["additionalContext"], "Use the pnpm lockfile.", "{wrapped}");
            }
        }
        let gemini = heard("gemini", "PostToolUse", &[note]).unwrap();
        assert_eq!(gemini["hookSpecificOutput"]["hookEventName"], "AfterTool");
        let copilot = json!({ "additionalContext": "Use the pnpm lockfile." });
        assert_eq!(heard("copilot", "PostToolUse", &[note]), Some(copilot));
        assert_eq!(heard("opencode", "PostToolUse", &[note]).unwrap()["context"], "Use the pnpm lockfile.");

        let claude = heard("claude", "Stop", &[note]).unwrap();
        assert_eq!(claude["hookSpecificOutput"]["hookEventName"], "Stop");
        assert_eq!(claude["hookSpecificOutput"]["additionalContext"], "Use the pnpm lockfile.");
        for blocks in ["codex", "qwen", "copilot"] {
            let said = json!({ "decision": "block", "reason": "Use the pnpm lockfile." });
            assert_eq!(heard(blocks, "Stop", &[note]), Some(said), "{blocks}");
        }
        let gemini = json!({ "decision": "deny", "reason": "Use the pnpm lockfile." });
        assert_eq!(heard("gemini", "Stop", &[note]), Some(gemini));
        assert_eq!(heard("opencode", "Stop", &[note]), Some(json!({ "context": "Use the pnpm lockfile." })));

        // Nothing said is nothing printed, and a turn that ends just ends.
        for provider in AGENTS {
            for (event, line) in [
                ("PreToolUse", "{}"),
                ("PostToolUse", "{}"),
                ("PostToolUse", r#"{"context":"  "}"#),
                ("Stop", "{}"),
                ("Stop", r#"{"stop":true}"#),
                ("Stop", "not json"),
            ] {
                assert_eq!(heard(provider, event, &[line]), None, "{provider} {event} {line}");
            }
            assert_eq!(heard(provider, "Stop", &[]), None, "{provider}");
        }
        let long = json!({ "context": "x".repeat(20_000) }).to_string();
        let said = heard("claude", "PostToolUse", &[&long]).unwrap();
        assert_eq!(said["hookSpecificOutput"]["additionalContext"].as_str().unwrap().len(), MAX_TOLD);
    }

    #[test]
    fn the_newer_agents_hear_each_word_as_they_take_it() {
        let before = |kind: &str, why: &str| {
            json!({ "hookSpecificOutput": {
                "hookEventName": "PreToolUse", "permissionDecision": kind, "permissionDecisionReason": why
            } })
        };
        let ask = r#"{"behavior":"ask","message":"Nobi: HIGH"}"#;
        for asks in ["codebuddy", "zcode", "grok", "qoder"] {
            assert_eq!(heard(asks, "PreToolUse", &[ask]), Some(before("ask", "Nobi: HIGH")), "{asks}");
        }
        for never in ["kimi", "vibe", "commandcode", "goose", "kiro", "devin", "droid", "auggie", "pi"] {
            assert_eq!(heard(never, "PreToolUse", &[ask]), None, "{never}: it would run the call");
        }

        let no = r#"{"behavior":"deny","message":"Not here."}"#;
        for plain in ["codebuddy", "zcode", "grok", "kimi", "commandcode", "qoder", "droid", "auggie"] {
            assert_eq!(heard(plain, "PreToolUse", &[no]), Some(before("deny", "Not here.")), "{plain}");
        }
        for (own, word) in [("vibe", "deny"), ("goose", "block"), ("devin", "block")] {
            let said = json!({ "decision": word, "reason": "Not here." });
            assert_eq!(heard(own, "PreToolUse", &[no]), Some(said), "{own}");
        }
        assert_eq!(heard("kiro", "PreToolUse", &[no]), None);

        let stop = r#"{"behavior":"deny","message":"Stopped.","stop":true}"#;
        for hard in ["codebuddy", "grok"] {
            assert_eq!(heard(hard, "PreToolUse", &[stop]).unwrap()["continue"], false, "{hard}");
        }
        for soft in ["zcode", "kimi", "vibe", "commandcode", "goose", "qoder", "devin", "droid", "auggie"] {
            assert!(heard(soft, "PreToolUse", &[stop]).unwrap().get("continue").is_none(), "{soft}");
        }
        let after = r#"{"stop":true,"message":"Stopped."}"#;
        for hard in ["grok", "commandcode"] {
            assert_eq!(heard(hard, "PostToolUse", &[after]).unwrap()["continue"], false, "{hard}");
        }
        for soft in ["codebuddy", "zcode", "kimi", "vibe", "goose", "qoder", "kiro", "devin", "droid", "auggie"] {
            assert_eq!(heard(soft, "PostToolUse", &[after]), None, "{soft}");
        }

        let note = r#"{"context":"Use pnpm."}"#;
        for told in ["codebuddy", "zcode", "grok", "commandcode", "qoder", "kiro", "devin", "droid", "auggie"] {
            let said = heard(told, "PostToolUse", &[note]).unwrap();
            assert_eq!(said["hookSpecificOutput"]["additionalContext"], "Use pnpm.", "{told}");
        }
        let vibe = json!({ "hook_specific_output": { "additional_context": "Use pnpm." } });
        assert_eq!(heard("vibe", "PostToolUse", &[note]), Some(vibe));
        assert_eq!(heard("goose", "PostToolUse", &[note]), None);
        // Kimi puts it below what it reads of the call, and has no place for it after one that failed.
        let kimi = heard("kimi", "PostToolUse", &[note]).unwrap();
        assert_eq!(
            kimi["hookSpecificOutput"],
            json!({ "hookEventName": "PostToolUse", "appendToolOutput": "Use pnpm." })
        );
        assert!(wanted("kimi", "PostToolUse", false) && !wanted("kimi", "PostToolUseFailure", false));
        for (own, word) in [("codebuddy", "block"), ("zcode", "block"), ("grok", "block"), ("vibe", "deny")] {
            let said = json!({ "decision": word, "reason": "Use pnpm." });
            assert_eq!(heard(own, "Stop", &[note]), Some(said), "{own}");
        }
        let kimi = heard("kimi", "Stop", &[note]).unwrap();
        assert_eq!(kimi["hookSpecificOutput"]["permissionDecision"], "deny", "goes on, with the message");
        for over in ["kiro", "auggie"] {
            assert_eq!(heard(over, "Stop", &[note]), None, "{over}");
        }

        // The user's own yes to a held call spares these their own question, and nobody else.
        let held = [r#"{"behavior":"hold"}"#, r#"{"behavior":"allow"}"#];
        for row in crate::table::ROWS.iter().filter(|row| row.deny != Deny::No) {
            let said = heard(row.tag, "PreToolUse", &held);
            let spares = ["copilot", "droid", "crush", "junie", "trae"];
            assert_eq!(said.is_some(), spares.contains(&row.tag), "{}", row.tag);
        }
    }

    #[test]
    fn the_agents_of_4_9_1_hear_each_word_as_they_take_it() {
        let [ask, no] = ["ask", "deny"].map(|kind| json!({ "behavior": kind, "message": "Nobi: HIGH" }).to_string());
        let claude = |kind: &str| {
            json!({ "hookSpecificOutput": {
                "hookEventName": "PreToolUse", "permissionDecision": kind, "permissionDecisionReason": "Nobi: HIGH"
            } })
        };
        for tag in ["minimax", "deepagents", "trae"] {
            assert_eq!(heard(tag, "PreToolUse", &[&ask]), Some(claude("ask")), "{tag}");
            assert_eq!(heard(tag, "PreToolUse", &[&no]), Some(claude("deny")), "{tag}");
        }
        let said = |tag: &str, word: &str| heard(tag, "PreToolUse", &[word]).unwrap_or_default();
        assert_eq!(
            (&said("junie", &ask)["decision"], &said("junie", &no)["decision"]),
            (&json!("ask"), &json!("deny"))
        );
        // Crush can't be made to ask: a word it doesn't know would have it run the call.
        assert_eq!((heard("crush", "PreToolUse", &[&ask]), &said("crush", &no)["decision"]), (None, &json!("deny")));
        for (tag, word, decision) in [("antigravity", &ask, "force_ask"), ("antigravity", &no, "deny")] {
            assert_eq!(said(tag, word), json!({ "decision": decision, "reason": "Nobi: HIGH" }), "{tag}");
        }

        let [note, stop] = [r#"{"context":"Use pnpm."}"#, r#"{"stop":true,"message":"Stopped."}"#];
        for tag in ["minimax", "deepagents", "junie", "trae"] {
            let said = heard(tag, "PostToolUse", &[note]).unwrap();
            assert_eq!(said["hookSpecificOutput"]["additionalContext"], "Use pnpm.", "{tag}");
            assert_eq!(
                heard(tag, "Stop", &[note]),
                Some(json!({ "decision": "block", "reason": "Use pnpm." })),
                "{tag}"
            );
        }
        assert_eq!(heard("crush", "PostToolUse", &[note]), Some(json!({ "context": "Use pnpm." })));
        for tag in ["minimax", "crush", "trae"] {
            assert_eq!(heard(tag, "PostToolUse", &[stop]).unwrap()["continue"], false, "{tag}");
        }
        for tag in ["deepagents", "junie"] {
            assert_eq!(heard(tag, "PostToolUse", &[stop]), None, "{tag}: it goes on all the same");
        }
        assert!(!wanted("crush", "Stop", false), "nothing keeps its turn from ending");
        // Cline's plugin is told in Claude Code's words, and can't be had to ask.
        assert_eq!(
            (heard("cline", "PreToolUse", &[&ask]), heard("cline", "PreToolUse", &[&no])),
            (None, Some(claude("deny")))
        );
        assert_eq!(
            heard("cline", "PostToolUse", &[note]).unwrap()["hookSpecificOutput"]["additionalContext"],
            "Use pnpm."
        );
        assert_eq!(heard("cline", "PostToolUse", &[stop]).unwrap()["continue"], false);
        assert!(!wanted("cline", "Stop", false), "nor its");

        // Antigravity is told before the next question to its model, not after the call.
        for event in ["PostToolUse", "PostToolUseFailure"] {
            assert!(!wanted("antigravity", event, false), "{event}");
        }
        assert!(wanted("antigravity", "PreModelRequest", false) && !wanted("minimax", "PreModelRequest", false));
        let told = json!({ "injectSteps": [{ "userMessage": "Use pnpm." }] });
        assert_eq!(heard("antigravity", "PreModelRequest", &[note]), Some(told));
        let ended = json!({ "terminationBehavior": "terminate" });
        assert_eq!(heard("antigravity", "PreModelRequest", &[stop]), Some(ended));
        let on = json!({ "decision": "continue", "reason": "Use pnpm." });
        assert_eq!(heard("antigravity", "Stop", &[note]), Some(on));

        // Those with a plugin of Nobi's hear the word as it is.
        for tag in ["omp", "dsh", "hermes", "amp"] {
            assert_eq!(said(tag, &no)["behavior"], "deny", "{tag}");
            assert_eq!(heard(tag, "PostToolUse", &[note]).unwrap()["context"], "Use pnpm.", "{tag}");
            assert_eq!(heard(tag, "Stop", &[note]).unwrap()["context"], "Use pnpm.", "{tag}");
            let asks = heard(tag, "PreToolUse", &[&ask]);
            assert_eq!(asks.is_some(), tag != "amp", "{tag}");
        }
    }

    #[test]
    fn a_held_call_goes_by_the_answer_and_asks_when_the_app_goes() {
        let hold = r#"{"behavior":"hold","message":"Nobi: HIGH"}"#;
        // Allowed: the agent goes on, and still asks what it would have asked.
        for provider in AGENTS {
            let allowed = heard(provider, "PreToolUse", &[hold, r#"{"behavior":"allow"}"#]);
            let expected = (provider == "copilot").then(|| json!({ "behavior": "allow" }));
            assert_eq!(allowed, expected, "{provider}");
        }
        let denied = heard("claude", "PreToolUse", &[hold, r#"{"behavior":"deny","message":"No."}"#]).unwrap();
        assert_eq!(denied["hookSpecificOutput"]["permissionDecision"], "deny");
        // Nobody answered, or the app is gone: the agent asks where it can, and is
        // never held up where it can't.
        for asks in ["claude", "qwen"] {
            let left = heard(asks, "PreToolUse", &[hold]).unwrap();
            assert_eq!(left["hookSpecificOutput"]["permissionDecision"], "ask", "{asks}");
        }
        // Version 2 of OpenCode then asks; the plugin has version 1 go on.
        assert_eq!(heard("opencode", "PreToolUse", &[hold]).unwrap()["behavior"], "ask");
        for goes_on in ["codex", "copilot"] {
            assert_eq!(heard(goes_on, "PreToolUse", &[hold]), None, "{goes_on}");
        }
        // The app names the time where the agent waits less than the relay would.
        let (_open, rx) = {
            let (tx, rx) = mpsc::channel();
            tx.send(r#"{"behavior":"hold","ms":120}"#.to_string()).unwrap();
            (tx, rx)
        };
        let started = Instant::now();
        assert!(listen(&rx, started, "qwen", "PreToolUse").is_some());
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn an_app_that_needs_longer_says_so() {
        let wait = r#"{"behavior":"wait","ms":4000}"#;
        let word = heard("claude", "PreToolUse", &[wait, r#"{"behavior":"ask","message":"unknown package"}"#]).unwrap();
        assert_eq!(word["hookSpecificOutput"]["permissionDecisionReason"], "unknown package");
        assert_eq!(heard("claude", "PreToolUse", &[wait, "{}"]), None);
        // However often it asks, the call is let go.
        let forever = [wait; 12];
        assert_eq!(heard("claude", "PreToolUse", &forever), None);
    }

    #[test]
    fn an_app_that_says_nothing_costs_a_moment_and_no_more() {
        let (_open, rx) = mpsc::channel::<String>();
        let started = Instant::now();
        assert_eq!(listen(&rx, started, "claude", "Stop"), None);
        assert!(started.elapsed() < FIRST_WORD, "less after a call than before one");
        let started = Instant::now();
        assert_eq!(listen(&rx, started, "claude", "PreToolUse"), None);
        assert!(started.elapsed() < FIRST_WORD + Duration::from_secs(1));
        // An app that hangs up without a word costs nothing.
        let (tx, rx) = mpsc::channel::<String>();
        drop(tx);
        let started = Instant::now();
        assert_eq!(listen(&rx, started, "claude", "PreToolUse"), None);
        assert!(started.elapsed() < Duration::from_millis(200));
    }

    #[test]
    fn the_app_gets_a_word_in_before_a_call_after_it_and_at_the_end() {
        for provider in AGENTS {
            for event in ["PreToolUse", "PostToolUse", "PostToolUseFailure", "Stop"] {
                assert!(wanted(provider, event, false), "{provider} {event}");
                // A request is answered as one.
                assert!(!wanted(provider, event, true), "{provider} {event}");
            }
            for event in ["SessionStart", "UserPromptSubmit", "Notification", "PermissionRequest", "StopFailure"] {
                assert!(!wanted(provider, event, false), "{provider} {event}");
            }
        }
        for other in ["cursor", "agent:aider"] {
            assert!(!wanted(other, "PreToolUse", false), "{other}");
            assert!(!wanted(other, "Stop", false), "{other}");
        }
    }
}
