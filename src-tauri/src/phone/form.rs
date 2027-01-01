//! What is filled in there with a few presses: an agent's questions, one after the other, and what a new session is to
//! be, before *Start?*. Sums alone: who pressed, what stands on the phone and what comes of it is `work.rs`'s.

use std::collections::BTreeSet;

use serde_json::{Map, Value};

use super::words::{a_line, leaves};
use super::{units, Text};
use crate::i18n::{pick, say};

/// A button: what stands on it, and the word it sends with the message's own.
pub type Key = (String, String);
pub type Keys = Vec<Vec<Key>>;

/// A message holds so much, in UTF-16 units; Telegram takes 4096.
const MESSAGE: usize = 4_000;
/// So much of a question is shown, and of a choice; one that is longer is asked at the computer.
const QUESTION: usize = 1_500;
const CHOICE: usize = 240;
/// So many choices, and so many questions at once.
const CHOICES: usize = 10;
const QUESTIONS: usize = 6;
/// What fits on a button without being cut by the phone.
const BUTTON: usize = 42;
/// The same where two stand beside each other.
const HALF: usize = 18;

/// Two in a row where both are short, else each on a line of its own.
pub fn in_rows(keys: Vec<Key>) -> Keys {
    let mut rows: Keys = Vec::new();
    for key in keys {
        let short = |key: &Key| units(&key.0) <= HALF;
        match rows.last_mut() {
            Some(row) if row.len() == 1 && short(&row[0]) && short(&key) => row.push(key),
            _ => rows.push(vec![key]),
        }
    }
    rows
}

// ── An agent's questions ──────────────────────────────────────────────────────

#[derive(Clone, Debug, PartialEq)]
struct Choice {
    /// As the agent wrote it: that is the answer.
    label: String,
    shown: String,
    about: String,
}

impl Choice {
    /// It is shown as it is: what nobody has seen whole isn't chosen there.
    fn can(&self) -> bool {
        self.shown == self.label
    }
}

#[derive(Clone, Debug)]
struct Question {
    /// Word for word: the answer is filed under it.
    key: String,
    shown: String,
    choices: Vec<Choice>,
    several: bool,
}

/// What a press or a line has come to.
#[derive(Debug, PartialEq)]
pub enum Step {
    /// It looks another way now.
    Shows,
    /// All of them have their answers.
    Done(Map<String, Value>),
    /// There is no such choice.
    Nothing,
}

/// A form of Claude Code's own (`AskUserQuestion`), as far as it was filled in.
#[derive(Clone, Debug)]
pub struct Asking {
    who: String,
    project: String,
    questions: Vec<Question>,
    answers: Vec<String>,
    /// Of the one that is open, where several may be chosen.
    picks: BTreeSet<usize>,
}

impl Asking {
    /// None: it can't be asked there whole.
    pub fn of(input: &Value, who: &str, project: &str) -> Option<Self> {
        let all = input["questions"].as_array()?;
        if all.is_empty() || all.len() > QUESTIONS {
            return None;
        }
        let questions: Vec<Question> = all.iter().map(Question::of).collect::<Option<_>>()?;
        // Two of the same words would have one answer.
        let names: BTreeSet<&str> = questions.iter().map(|one| one.key.as_str()).collect();
        if names.len() < questions.len() {
            return None;
        }
        let (who, project, count) = (who.to_string(), project.to_string(), questions.len());
        let mut form = Self { who, project, questions, answers: Vec::new(), picks: BTreeSet::new() };
        // One that Telegram wouldn't take would be asked by nobody.
        let fits = |answered| {
            form.answers = vec![String::new(); answered];
            units(&form.shows().0.text) <= MESSAGE
        };
        let fit = (0..count).all(fits);
        form.answers.clear();
        fit.then_some(form)
    }

    fn open(&self) -> Option<&Question> {
        self.questions.get(self.answers.len())
    }

    pub fn shows(&self) -> (Text, Keys) {
        let mut text = Text::default();
        let Some(open) = self.open() else { return (text, Vec::new()) };
        text.mark("bold", &self.project);
        text.put("\n").put(&say!(
            "{agent} has a question for you.",
            "{agent} sana bir soru soruyor.",
            agent = self.who
        ));
        if self.questions.len() > 1 {
            text.put(&format!(" {}/{}", self.answers.len() + 1, self.questions.len()));
        }
        text.put("\n\n").mark("blockquote", &open.shown).put("\n");
        for (n, choice) in open.choices.iter().enumerate() {
            text.put(&format!("\n{}. {}", n + 1, choice.shown));
            if !choice.about.is_empty() {
                text.put(&format!(" · {}", choice.about));
            }
        }
        text.put("\n\n");
        text.put(pick("Choose, or reply in your own words.", "Seç ya da kendi sözlerinle yanıtla."));
        let key = |(n, choice): (usize, &Choice)| {
            let mark = if self.picks.contains(&n) { "☑ " } else { "" };
            (format!("{mark}{}", a_line(&choice.shown, BUTTON)), n.to_string())
        };
        let mut keys =
            in_rows(open.choices.iter().enumerate().filter(|(_, choice)| choice.can()).map(key).collect::<Vec<_>>());
        if open.several && !self.picks.is_empty() {
            keys.push(vec![(pick("Done", "Tamam").into(), "ok".into())]);
        }
        (text, keys)
    }

    pub fn press(&mut self, key: &str) -> Step {
        let Some(open) = self.open() else { return Step::Nothing };
        if key == "ok" && open.several && !self.picks.is_empty() {
            let labels: Vec<&str> = self.picks.iter().map(|n| open.choices[*n].label.as_str()).collect();
            return self.answer(labels.join(", "));
        }
        let Some(n) = key.parse::<usize>().ok().filter(|n| open.choices.get(*n).is_some_and(Choice::can)) else {
            return Step::Nothing;
        };
        if open.several {
            if !self.picks.remove(&n) {
                self.picks.insert(n);
            }
            return Step::Shows;
        }
        let label = open.choices[n].label.clone();
        self.answer(label)
    }

    /// Their own words; where several may be chosen, behind what was.
    pub fn write(&mut self, text: &str) -> Step {
        let Some(open) = self.open() else { return Step::Nothing };
        let chosen = self.picks.iter().map(|n| open.choices[*n].label.as_str());
        let all: Vec<&str> = chosen.chain([text.trim()]).filter(|part| !part.is_empty()).collect();
        if all.is_empty() {
            return Step::Nothing;
        }
        let all = all.join(", ");
        self.answer(all)
    }

    fn answer(&mut self, answer: String) -> Step {
        self.answers.push(answer);
        self.picks.clear();
        if self.answers.len() < self.questions.len() {
            return Step::Shows;
        }
        let keys = self.questions.iter().map(|one| one.key.clone());
        Step::Done(keys.zip(self.answers.iter().cloned().map(Value::String)).collect())
    }

    /// It wasn't taken: the last answer is asked for again.
    pub fn back(&mut self) {
        self.answers.pop();
    }
}

impl Question {
    fn of(raw: &Value) -> Option<Self> {
        let text = |value: &Value| value.as_str().unwrap_or_default().trim().to_string();
        let key = raw["question"].as_str()?.to_string();
        let head = text(&raw["header"]);
        let whole = if key.trim().is_empty() { head } else { key.trim().to_string() };
        if whole.is_empty() || units(&whole) > QUESTION {
            return None;
        }
        let choices: Vec<Choice> = raw["options"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|one| (text(&one["label"]), text(&one["description"])))
            .filter(|(label, _)| !label.is_empty())
            .map(|(label, about)| Choice { shown: leaves(&label, CHOICE), about: a_line(&about, CHOICE), label })
            .collect();
        if choices.len() > CHOICES {
            return None;
        }
        Some(Self { shown: leaves(&whole, QUESTION), key, choices, several: raw["multiSelect"] == true })
    }
}

// ── A new session ─────────────────────────────────────────────────────────────

/// A project that an agent can be started in: Nobi knows it, and the phone names it by its number.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize)]
pub struct Place {
    pub folder: String,
    pub name: String,
}

#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize)]
pub struct Starts {
    pub id: String,
    pub name: String,
}

/// So many of each are offered.
const OFFERED: usize = 8;
/// So much of the task stands above the button: all of it is its user's own message, right there.
const TASK: usize = 1_200;

/// What a new session is to be.
#[derive(Clone, Debug, PartialEq)]
pub struct New {
    pub task: String,
    places: Vec<Place>,
    agents: Vec<Starts>,
    place: usize,
    agent: usize,
    /// In a worktree of its own; None: there can be none in that project.
    pub tree: Option<bool>,
}

/// What a press on it has come to.
#[derive(Debug, PartialEq, Eq)]
pub enum Pressed {
    /// Another project: whether there can be a worktree is to be looked up.
    Elsewhere,
    Shows,
    Starts,
    Stays,
    Nothing,
}

impl New {
    /// `last`: the agent that was started last. None: there is nobody to start, or nowhere.
    pub fn of(task: String, mut places: Vec<Place>, mut agents: Vec<Starts>, last: &str) -> Option<Self> {
        places.truncate(OFFERED);
        agents.truncate(OFFERED);
        if places.is_empty() || agents.is_empty() {
            return None;
        }
        let agent = agents.iter().position(|one| one.id == last).unwrap_or_default();
        Some(Self { task, places, agents, place: 0, agent, tree: None })
    }

    pub fn place(&self) -> &Place {
        &self.places[self.place]
    }

    pub fn agent(&self) -> &Starts {
        &self.agents[self.agent]
    }

    fn said_to(&self, what: impl Fn(&Self) -> usize, n: usize, name: &str) -> String {
        format!("{}{}", if what(self) == n { "● " } else { "" }, a_line(name, BUTTON))
    }

    /// Who, where, and what it is told, in one line under the other.
    pub fn says(&self) -> Text {
        let mut text = Text::default();
        text.mark("bold", &format!("{} · {}", a_line(&self.agent().name, 60), a_line(&self.place().name, 60)));
        if self.tree == Some(true) {
            text.put("\n").put(pick("In a new worktree", "Yeni bir worktree'de"));
        }
        text.put("\n\n").mark("blockquote", &leaves_as_written(&self.task, TASK));
        text
    }

    pub fn shows(&self) -> (Text, Keys) {
        let mut text = self.says();
        text.put("\n\n").put(pick("Start?", "Başlat?"));
        let places = self.places.iter().enumerate();
        let places = places.map(|(n, one)| (self.said_to(|new| new.place, n, &one.name), format!("p{n}")));
        let agents = self.agents.iter().enumerate();
        let agents = agents.map(|(n, one)| (self.said_to(|new| new.agent, n, &one.name), format!("a{n}")));
        // What can't be chosen isn't asked.
        let mut keys = if self.places.len() > 1 { in_rows(places.collect()) } else { Vec::new() };
        if self.agents.len() > 1 {
            keys.extend(in_rows(agents.collect()));
        }
        if let Some(tree) = self.tree {
            let mark = if tree { "☑" } else { "☐" };
            keys.push(vec![(format!("{mark} {}", pick("New worktree", "Yeni worktree")), "t".into())]);
        }
        keys.push(vec![(pick("Cancel", "Vazgeç").into(), "no".into()), (pick("Start", "Başlat").into(), "go".into())]);
        (text, keys)
    }

    pub fn press(&mut self, key: &str) -> Pressed {
        let number = |prefix: char, most: usize| {
            key.strip_prefix(prefix).and_then(|n| n.parse::<usize>().ok()).filter(|n| *n < most)
        };
        if let Some(n) = number('p', self.places.len()) {
            let other = self.place != n;
            self.place = n;
            return if other { Pressed::Elsewhere } else { Pressed::Shows };
        }
        if let Some(n) = number('a', self.agents.len()) {
            self.agent = n;
            return Pressed::Shows;
        }
        match (key, self.tree) {
            ("t", Some(tree)) => {
                self.tree = Some(!tree);
                Pressed::Shows
            }
            ("go", _) => Pressed::Starts,
            ("no", _) => Pressed::Stays,
            _ => Pressed::Nothing,
        }
    }
}

/// Its user's own words, which came from there: cut, and not masked.
pub fn leaves_as_written(text: &str, most: usize) -> String {
    if units(text) <= most {
        text.to_string()
    } else {
        format!("{}…", super::cut(text, most - 1).0.trim_end())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn one(question: &str, labels: &[&str], several: bool) -> Value {
        let options: Vec<Value> = labels.iter().map(|label| json!({ "label": label, "description": "" })).collect();
        json!({ "question": question, "header": "H", "options": options, "multiSelect": several })
    }

    fn asking(questions: Vec<Value>) -> Option<Asking> {
        Asking::of(&json!({ "questions": questions }), "Claude Code", "shop-web")
    }

    fn done(step: Step) -> Value {
        match step {
            Step::Done(answers) => Value::Object(answers),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn questions_are_answered_one_after_the_other_by_tapping_or_in_words() {
        let mut form = asking(vec![
            one("Which framework?", &["React", "Vue"], false),
            one("Which tests?", &["Unit", "E2E", "None"], true),
            one("Name?", &[], false),
        ])
        .unwrap();
        let (text, keys) = form.shows();
        assert!(text.text.contains("Which framework?") && text.text.contains("1. React") && text.text.contains("1/3"));
        assert_eq!(keys, [[("React".to_string(), "0".to_string()), ("Vue".to_string(), "1".to_string())]]);
        for none in ["2", "ok", "x", "-1", ""] {
            assert_eq!(form.press(none), Step::Nothing, "{none}");
        }
        assert_eq!(form.press("1"), Step::Shows);
        // Several: each press is a tick, and "Done" comes with the first of them.
        assert_eq!(form.press("ok"), Step::Nothing);
        for key in ["0", "1", "0"] {
            assert_eq!(form.press(key), Step::Shows);
        }
        let (_, keys) = form.shows();
        assert!(keys.iter().flatten().any(|(says, _)| says == "☑ E2E"), "{keys:?}");
        assert_eq!(keys.last().unwrap()[0].1, "ok");
        assert_eq!(form.write("and lint"), Step::Shows);
        assert_eq!(form.write("  "), Step::Nothing);
        let answers = done(form.write("cart"));
        assert_eq!(answers, json!({ "Which framework?": "Vue", "Which tests?": "E2E, and lint", "Name?": "cart" }));
        // The computer didn't take it.
        form.back();
        assert!(form.shows().0.text.contains("Name?"));
        assert_eq!(done(form.write("shop"))["Name?"], "shop");
    }

    #[test]
    fn what_isn_t_seen_whole_isn_t_chosen_there() {
        let key = format!("ghp_{}", "a1B2c3D4e5F6".repeat(3));
        let long = "x".repeat(CHOICE + 1);
        let form = asking(vec![one("Which?", &["A", &key, &long, "B\u{202E}x"], false)]).unwrap();
        let (text, keys) = form.shows();
        assert!(!text.text.contains(&key) && !text.text.contains('\u{202E}'));
        assert_eq!(keys, [[("A".to_string(), "0".to_string())]]);
        let mut form = form;
        for hidden in ["1", "2", "3"] {
            assert_eq!(form.press(hidden), Step::Nothing, "a made-up press");
        }
        for odd in [
            vec![one(&"y".repeat(QUESTION + 1), &["A"], false)],
            vec![one("Same?", &["A"], false), one("Same?", &["B"], false)],
            vec![json!({ "options": [] })],
            vec![json!("x")],
            Vec::new(),
            vec![one("Which?", &["a"; CHOICES + 1], false)],
            vec![one("Q", &["a"], false); QUESTIONS + 1],
            // Each of them fits, and all together don't: not in the first one, nor in any later.
            vec![one(&"y".repeat(QUESTION), &[&*"z".repeat(CHOICE); CHOICES], false)],
            vec![one("Short?", &["A"], false), one(&"y".repeat(QUESTION), &[&*"z".repeat(CHOICE); CHOICES], false)],
        ] {
            assert!(asking(odd).is_none());
        }
        assert!(asking(vec![one(&"y".repeat(QUESTION), &["A", "B"], false)]).is_some());
    }

    fn new() -> New {
        let place = |name: &str| Place { folder: format!("/w/{name}"), name: name.into() };
        let agent = |id: &str, name: &str| Starts { id: id.into(), name: name.into() };
        let (places, agents) =
            (vec![place("shop-web"), place("api")], vec![agent("claude", "Claude Code"), agent("codex", "Codex")]);
        New::of("fix the login test".into(), places, agents, "codex").unwrap()
    }

    #[test]
    fn a_new_session_says_who_where_and_what_before_it_starts() {
        let mut form = new();
        assert_eq!((form.agent().id.as_str(), form.place().folder.as_str()), ("codex", "/w/shop-web"));
        let (text, keys) = form.shows();
        assert!(text.text.starts_with("Codex · shop-web") && text.text.contains("fix the login test"), "{}", text.text);
        let codes: Vec<&str> = keys.iter().flatten().map(|(_, code)| code.as_str()).collect();
        assert_eq!(codes, ["p0", "p1", "a0", "a1", "no", "go"]);
        assert_eq!(form.press("t"), Pressed::Nothing, "no worktree can be had there");
        assert_eq!((form.press("p0"), form.press("p1")), (Pressed::Shows, Pressed::Elsewhere));
        form.tree = Some(true);
        assert_eq!((form.press("a0"), form.press("t"), form.tree), (Pressed::Shows, Pressed::Shows, Some(false)));
        for none in ["p2", "a9", "p", "/etc", "go ", ""] {
            assert_eq!(form.press(none), Pressed::Nothing, "{none}");
        }
        assert_eq!((form.press("go"), form.press("no")), (Pressed::Starts, Pressed::Stays));
        assert_eq!((form.agent().name.as_str(), form.place().name.as_str()), ("Claude Code", "api"));
        // Nothing to choose, nothing to ask.
        let one = New::of("x y".into(), vec![Place::default()], vec![Starts::default()], "").unwrap();
        assert_eq!(one.shows().1.len(), 1);
        assert!(New::of("x".into(), Vec::new(), vec![Starts::default()], "").is_none());
    }
}
