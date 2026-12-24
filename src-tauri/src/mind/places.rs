//! Where something is in a picture, as each family of models says it.
//!
//! Asked where a button is, a model answers with four numbers, and each family has learnt to count in a way of its
//! own: in the pixels of the picture or in thousandths of it, across first or down first, under a name of its own.
//! Asked in another way, many of them count in their own all the same, and what is drawn from that lies somewhere else
//! on the screen. So each is asked in the form its maker describes (`TABLE`, read in December 2026), and what it
//! answers is turned into parts of the picture here. The pages know one form only (`src/core/steps.ts`).
//!
//! A model that isn't in the table is not asked for places: its answer is words.
//!
//! The page says that it wants places, and how large the picture is, by a mark in its question
//! (`{{places 2000 1125}}`). In its stead whoever is asked gets the form.

use serde_json::{json, Value};

use super::Who;

/// How a family says where something is.
#[derive(Debug, PartialEq)]
pub struct Form {
    /// What its models are called …
    called: &'static str,
    /// … from which number on, …
    from: (u32, u32),
    /// … and which word stands behind the number of those that see, where others don't.
    with: Option<&'static str>,
    /// The name of the four numbers.
    key: &'static str,
    /// Down before across: top, left, bottom, right.
    down_first: bool,
    counts: Counts,
    /// So far off one of them may be: nobody can tell more closely where the thing ends.
    off: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Counts {
    /// In pixels of the picture as the model gets to see it.
    Pixels(Limit),
    /// In thousandths of its width and its height.
    Thousandths,
}

/// The largest picture that a model gets to see as it is.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Limit {
    /// Its longer side.
    edge: u32,
    /// It is looked at in squares of so many pixels, and there are at most so many of them.
    square: u32,
    most: u32,
    /// Its maker says how large a larger one is made. Otherwise nobody knows in which pixels it counts then.
    told: bool,
}

const fn in_pixels(called: &'static str, from: (u32, u32), limit: Limit) -> Form {
    // Under the name "box_2d" Claude counts in some other way (arXiv 2606.04282, table 9). A quarter of a square is as
    // close as one of these comes to an edge that it sees well.
    Form { called, from, with: None, key: "box", down_first: false, counts: Counts::Pixels(limit), off: 8.0 }
}

const fn in_thousandths(called: &'static str, from: (u32, u32), key: &'static str, down_first: bool) -> Form {
    Form { called, from, with: None, key, down_first, counts: Counts::Thousandths, off: 5.0 }
}

/// The first that fits counts.
///
/// - Anthropic: platform.claude.com, "Coordinates and bounding boxes" and "Resolution and token cost".
/// - OpenAI: Microsoft's "GPT capability in understanding coordinates: how GPT-5.4 …" (Foundry blog), and the limits
///   in arXiv 2606.04282, which compares the forms of all of them. GPT-5.2 and older are often far off.
/// - Google: ai.google.dev, "Image understanding", for Gemini and for Gemma.
/// - Qwen: arXiv 2511.21631, 3.2.4. Before 3 it counted in the pixels of a picture that each server made smaller in
///   its own way: nobody can tell where that is.
/// - Z.ai: docs.z.ai, GLM-4.6V. Mistral: docs.mistral.ai, "BBox and Object Detection", for Large 4 alone.
const TABLE: [Form; 9] = [
    in_pixels("claude", (4, 7), Limit { edge: 2576, square: 28, most: 4784, told: true }),
    in_pixels("claude", (1, 0), Limit { edge: 1568, square: 28, most: 1568, told: true }),
    in_pixels("gpt", (5, 4), Limit { edge: 2048, square: 32, most: 2500, told: false }),
    in_thousandths("gemini", (2, 0), "box_2d", true),
    Form { off: 10.0, ..in_thousandths("gemma", (3, 0), "box_2d", true) },
    Form { off: 10.0, ..in_thousandths("qwen", (3, 5), "bbox_2d", false) },
    Form { off: 10.0, with: Some("vl"), ..in_thousandths("qwen", (3, 0), "bbox_2d", false) },
    Form { off: 10.0, with: Some("v"), ..in_thousandths("glm", (4, 5), "bbox_2d", false) },
    Form { off: 10.0, ..in_thousandths("mistral-large", (4, 0), "box_2d", false) },
];

/// The number behind a family's name, and what comes after it: "-sonnet-5-6" is 5.6, "3-vl:8b" is 3 and "-vl:8b",
/// "-4-20250514" is 4. None where there is only a day or a size.
fn number(rest: &str) -> Option<((u32, u32), &str)> {
    let digits = |s: &str| s.bytes().take_while(u8::is_ascii_digit).count();
    let rest = &rest[rest.find(|c: char| c.is_ascii_digit())?..];
    let n = digits(rest);
    let (major, after) = rest.split_at(n);
    if n > 2 || after.starts_with('b') {
        return None;
    }
    let next = after.get(1..).unwrap_or_default();
    let m = digits(next);
    let ends = !next[m..].starts_with(|c: char| c.is_ascii_alphanumeric());
    let is_one = (1..=2).contains(&m) && (after.starts_with('.') || after.starts_with('-') && ends);
    let (minor, after) = if is_one { next.split_at(m) } else { ("0", after) };
    Some(((major.parse().ok()?, minor.parse().ok()?), after))
}

impl Form {
    /// How `who` says it, with this `model`; "" as long as nobody knows which one answers. None: it isn't asked.
    pub fn of(who: Who, model: &str) -> Option<&'static Form> {
        let model = match (who, model) {
            // Claude Code says it with its answer; what all of Claude's are asked is the same.
            (Who::Claude, "") => "claude-5",
            // Codex doesn't say it. What it offers today is new enough.
            (Who::Codex, "") => "gpt-6",
            _ => model,
        }
        .to_lowercase();
        TABLE.iter().find(|form| {
            let Some(at) = model.find(form.called) else { return false };
            let Some((number, after)) = number(&model[at + form.called.len()..]) else { return false };
            let mut words = after.split(|c: char| !c.is_ascii_alphanumeric());
            number >= form.from && form.with.is_none_or(|with| words.any(|word| word == with))
        })
    }

    /// How large the picture is that the model gets to see. None: nobody knows.
    fn sees(&self, (wide, tall): (u32, u32)) -> Option<(u32, u32)> {
        match self.counts {
            Counts::Pixels(limit) if limit.holds(wide, tall) => Some((wide, tall)),
            Counts::Pixels(limit) => limit.told.then(|| limit.fitted(wide, tall)),
            Counts::Thousandths => Some((1000, 1000)),
        }
    }

    /// What it is told.
    fn asks(&self, (wide, tall): (u32, u32)) -> String {
        let (key, numbers) = (self.key, if self.down_first { "y1, x1, y2, x2" } else { "x1, y1, x2, y2" });
        let counts = match self.counts {
            // Told how large the picture is, OpenAI's are closer; Anthropic's count in what they see.
            Counts::Pixels(Limit { told: false, .. }) => {
                format!("in pixels of the picture, which is {wide} wide and {tall} tall")
            }
            Counts::Pixels(_) => "in pixel coordinates".into(),
            Counts::Thousandths => "normalized to 0-1000".into(),
        };
        format!(
            "Where a step goes to a button, a menu, a field or anything else that is to be seen in the picture, put a \
             line of its own right after that step, exactly in this form. The thing is then marked on the user's \
             screen, so don't speak of the line:\n\
             {MARK} {{\"{key}\": [{numbers}], \"label\": \"the words on it, or a short name for it\"}}\n\
             `{key}` is the top-left and the bottom-right corner of that one thing, {counts}. There is no such line for \
             a step whose thing isn't in the picture, for one you can't tell from the next, and never for a button \
             that lets a program or an agent do something."
        )
    }

    /// What one line says, in parts of the picture; None when it can't be meant so.
    fn read(&self, line: &str, size: (u32, u32)) -> Option<Value> {
        let said: Value = serde_json::from_str(line).ok()?;
        let numbers = said[self.key].as_array().filter(|all| all.len() == 4)?;
        let mut n = [0.0; 4];
        for (to, from) in n.iter_mut().zip(numbers) {
            *to = from.as_f64()?;
        }
        if self.down_first {
            n = [n[1], n[0], n[3], n[2]];
        }
        let (wide, tall) = self.sees(size)?;
        let (wide, tall) = (f64::from(wide), f64::from(tall));
        // A little beyond the edge is the edge; more than that is counted in some other way.
        let part = |v: f64, all: f64| (-0.02..=1.02).contains(&(v / all)).then(|| (v / all).clamp(0.0, 1.0));
        let (x1, y1, x2, y2) = (part(n[0], wide)?, part(n[1], tall)?, part(n[2], wide)?, part(n[3], tall)?);
        let (left, right, top, low) = (x1.min(x2), x1.max(x2), y1.min(y2), y1.max(y2));
        // A quarter of the picture is no place in it.
        if (right - left) * (low - top) > 0.25 {
            return None;
        }
        let name = named(said["label"].as_str().unwrap_or_default());
        Some(json!({"at": [left, top, right, low], "off": [self.off / wide, self.off / tall], "name": name}))
    }
}

impl Limit {
    fn holds(self, wide: u32, tall: u32) -> bool {
        wide.max(tall).next_multiple_of(self.square) <= self.edge
            && u64::from(wide.div_ceil(self.square)) * u64::from(tall.div_ceil(self.square)) <= u64::from(self.most)
    }

    /// How large Anthropic makes a picture that is too large: the largest of the same shape that fits. The shorter
    /// side is rounded to the even one of two that are equally near.
    fn fitted(self, wide: u32, tall: u32) -> (u32, u32) {
        if tall > wide {
            let (tall, wide) = self.fitted(tall, wide);
            return (wide, tall);
        }
        let shape = f64::from(wide) / f64::from(tall.max(1));
        let shorter = |longer: u32| (f64::from(longer) / shape).round_ties_even().max(1.0) as u32;
        let (mut fits, mut too_large) = (1, wide);
        while fits + 1 < too_large {
            let middle = (fits + too_large) / 2;
            if self.holds(middle, shorter(middle)) {
                fits = middle;
            } else {
                too_large = middle;
            }
        }
        (fits, shorter(fits))
    }
}

/// How such a line begins.
const MARK: &str = "::point";
/// Letters in the name of a thing.
const MOST_NAMED: usize = 40;

/// A name as it is written beside the thing: one line of letters that are seen, in the order they are read in.
fn named(text: &str) -> String {
    let turns =
        |c: char| matches!(c, '\u{200E}' | '\u{200F}' | '\u{061C}' | '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}');
    let words = text.split_whitespace().collect::<Vec<_>>().join(" ");
    words.chars().filter(|c| !c.is_control() && !turns(*c)).take(MOST_NAMED).collect()
}

/// The page's mark in a question: where it stands, and how large the picture is.
fn wanted(question: &str) -> Option<(std::ops::Range<usize>, (u32, u32))> {
    let begin = question.find("{{places ")?;
    let end = begin + question[begin..].find("}}")?;
    let mut size = question[begin + "{{places ".len()..end].split(' ').map(|n| n.parse().ok().filter(|n| *n > 0));
    Some((begin..end + 2, (size.next()??, size.next()??)))
}

/// Whether an answer to it may say where something is.
pub fn are_wanted(question: &str) -> bool {
    wanted(question).is_some()
}

/// The question as `who` gets it: with the form of its own where the page wants places, or without a word of them.
pub fn asked(question: &str, who: Who, model: &str) -> String {
    let Some((mark, size)) = wanted(question) else { return question.into() };
    let form = Form::of(who, model).filter(|form| form.sees(size).is_some());
    let asks = form.map_or_else(String::new, |form| form.asks(size));
    format!("{}{asks}{}", &question[..mark.start], &question[mark.end..])
}

/// The answer to it as the page gets it: with places in parts of the picture, and without those that can't be right.
pub fn read(answer: &str, question: &str, who: Who, model: &str) -> String {
    let form = wanted(question).zip(Form::of(who, model));
    let line = |line: &str| {
        // Some put it into a list, or into code.
        let bare = line.trim().trim_start_matches(['-', '*', ' ']).trim_matches('`');
        let Some(said) = bare.strip_prefix(MARK) else { return Some(line.to_string()) };
        let ((_, size), form) = form.as_ref()?;
        Some(format!("{MARK} {}", form.read(said.trim(), *size)?))
    };
    answer.lines().filter_map(line).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(model: &str) -> Option<(&'static str, bool, bool, Option<u32>)> {
        let form = Form::of(Who::OpenRouter, model)?;
        let limit = match form.counts {
            Counts::Pixels(limit) => Some(limit.edge),
            Counts::Thousandths => None,
        };
        Some((form.key, form.down_first, limit.is_some(), limit))
    }

    #[test]
    fn each_family_is_asked_in_the_form_its_maker_describes() {
        let (new, old) = (Some(("box", false, true, Some(2576))), Some(("box", false, true, Some(1568))));
        for model in ["claude-sonnet-5-6", "claude-haiku-5-5", "anthropic/claude-opus-4.8", "claude-opus-4-7-20260301"]
        {
            assert_eq!(form(model), new, "{model}");
        }
        for model in ["claude-haiku-4-5-20251001", "claude-3-5-sonnet-20241022", "claude-sonnet-4-20250514"] {
            assert_eq!(form(model), old, "{model}");
        }
        for model in ["gpt-5.4", "gpt-5.4-mini", "openai/gpt-6-astra", "gpt-6.2-sol"] {
            assert_eq!(form(model), Some(("box", false, true, Some(2048))), "{model}");
        }
        for model in ["gemini-3.8-flash", "google/gemini-2.5-pro", "gemma4:31b", "gemma-3-12b-it"] {
            assert_eq!(form(model), Some(("box_2d", true, false, None)), "{model}");
        }
        for model in ["qwen3-vl:8b", "qwen/qwen3-vl-235b-a22b-instruct", "qwen3.5:9b", "GLM-4.6V", "z-ai/glm-5v-turbo"]
        {
            assert_eq!(form(model), Some(("bbox_2d", false, false, None)), "{model}");
        }
        assert_eq!(form("mistralai/mistral-large-4"), Some(("box_2d", false, false, None)));
    }

    #[test]
    fn whoever_has_no_form_that_anybody_describes_is_not_asked() {
        for model in [
            "",
            "gpt-4o",
            "chatgpt-4o-latest",
            "gpt-5.2",
            "gpt-oss:120b",
            "o3",
            "qwen2.5vl:7b",
            "qwen3:32b",
            "deepseek-r1-distill-qwen-32b",
            "glm-4.6",
            "glm-4.6-preview",
            "mistral-large-2411",
            "mistral-large-latest",
            "llama4:scout",
            "grok-4",
            "llava",
            "gemini-pro-latest",
        ] {
            assert_eq!(form(model), None, "{model}");
            let question = "Where?\n{{places 1000 500}}\nBe brief.";
            assert_eq!(asked(question, Who::Own, model), "Where?\n\nBe brief.", "{model}");
            let answer = "1. Press Save.\n::point {\"box\":[10,10,20,20]}\n2. Close it.";
            assert_eq!(read(answer, question, Who::Own, model), "1. Press Save.\n2. Close it.", "{model}");
        }
    }

    /// The numbers of Anthropic's own page, and for the larger tier those of arXiv 2606.04282.
    #[test]
    fn a_picture_that_is_too_large_is_counted_in_as_anthropic_makes_it() {
        let sees = |model: &str, size| Form::of(Who::Anthropic, model).unwrap().sees(size).unwrap();
        for (given, seen) in [((1920, 1080), (1456, 819)), ((1075, 1520), (924, 1307)), ((1000, 700), (1000, 700))] {
            assert_eq!(sees("claude-haiku-4-5", given), seen);
        }
        for (given, seen) in [((1920, 1080), (1920, 1080)), ((1075, 1520), (1075, 1520)), ((4096, 3072), (2212, 1659))]
        {
            assert_eq!(sees("claude-opus-5-5", given), seen);
        }
        assert_eq!(Form::of(Who::OpenAi, "gpt-5.4").unwrap().sees((4096, 3072)), None, "nobody says how large");
    }

    /// The same button for all of them, each in its own numbers: 960 to 1056 across and 540 to 572 down on a picture of
    /// 1920 × 1080.
    #[test]
    fn the_same_button_is_the_same_place_whoever_says_it() {
        let question = "Where?\n{{places 1920 1080}}";
        let lines = [
            (Who::Claude, "claude-sonnet-5-6", r#"{"box":[960,540,1056,572],"label":"Save"}"#),
            (Who::Anthropic, "claude-haiku-4-5", r#"{"box":[728,409.5,800.8,433.767],"label":"Save"}"#),
            (Who::Codex, "", r#"{"box": [960, 540, 1056, 572], "label": "Save"}"#),
            (Who::ChatGpt, "gpt-6-astra", r#"{"box":[1056,572,960,540],"label":"Save"}"#),
            (Who::Gemini, "gemini-3.8-flash", r#"{"box_2d":[500,500,529.63,550],"label":"Save"}"#),
            (Who::Ollama, "gemma4:31b", r#"{"box_2d":[500,500,529.63,550],"label":"Save"}"#),
            (Who::Ollama, "qwen3-vl:8b", r#"{"bbox_2d":[500,500,550,529.63],"label":"Save"}"#),
            (Who::Own, "glm-4.6v", r#"{"bbox_2d":[500,500,550,529.63],"label":"Save"}"#),
            (Who::OpenRouter, "mistralai/mistral-large-4", r#"{"box_2d":[500,500,550,529.63],"label":"Save"}"#),
        ];
        for (who, model, line) in lines {
            for dressed in [format!("::point {line}"), format!("- `::point {line}`"), format!("  ::point{line}")] {
                let said = read(&format!("Press it.\n{dressed}\nDone."), question, who, model);
                let [before, place, after] = said.lines().collect::<Vec<_>>()[..] else { panic!("{model}: {said}") };
                assert_eq!((before, after), ("Press it.", "Done."));
                let place: Value = serde_json::from_str(place.strip_prefix("::point ").unwrap()).unwrap();
                let at: Vec<f64> = place["at"].as_array().unwrap().iter().filter_map(Value::as_f64).collect();
                for (part, wanted) in at.iter().zip([0.5, 0.5, 0.55, 572.0 / 1080.0]) {
                    assert!((part - wanted).abs() < 1e-5, "{model}: {at:?}");
                }
                assert_eq!(place["name"], "Save");
            }
        }
    }

    #[test]
    fn it_says_how_far_off_it_may_be() {
        let off = |who, model: &str, line: &str| {
            let said = read(&format!("::point {line}"), "{{places 1600 800}}", who, model);
            let place: Value = serde_json::from_str(said.strip_prefix("::point ").unwrap()).unwrap();
            (place["off"][0].as_f64().unwrap() * 1600.0, place["off"][1].as_f64().unwrap() * 800.0)
        };
        let near =
            |(x, y): (f64, f64), to: (f64, f64)| assert!((x - to.0).abs() < 1e-9 && (y - to.1).abs() < 1e-9, "{x} {y}");
        near(off(Who::Claude, "claude-sonnet-5-6", r#"{"box":[0,0,9,9]}"#), (8.0, 8.0));
        near(off(Who::Gemini, "gemini-3.8-flash", r#"{"box_2d":[0,0,9,9]}"#), (8.0, 4.0));
        near(off(Who::Ollama, "gemma3:4b", r#"{"box_2d":[0,0,9,9]}"#), (16.0, 8.0));
        // An older Claude sees a smaller picture, and so knows less of the one that was given.
        assert!(off(Who::Claude, "claude-haiku-4-5", r#"{"box":[0,0,9,9]}"#).0 > 8.0);
    }

    #[test]
    fn what_cannot_be_meant_so_is_no_place() {
        let read = |line: &str| read(line, "{{places 1000 500}}", Who::Claude, "claude-sonnet-5-6");
        assert!(read(r#"::point {"box":[1004,-3,900,40],"label":"a little over"}"#).contains("[0.9,0.0,1.0,0.08]"));
        for line in [
            r#"::point {"box":[1200,10,1300,40]}"#,
            r#"::point {"box":[10,10,20]}"#,
            r#"::point {"box":[10,10,20,"30"]}"#,
            r#"::point {"box_2d":[10,10,20,30]}"#,
            r#"::point {"box":null,"label":"nothing to press"}"#,
            r#"::point {"box":[0,0,900,400],"label":"half of the screen"}"#,
            "::point [10,10,20,30]",
            "::point",
        ] {
            assert_eq!(read(line), "", "{line}");
        }
        // The name is one line, and no longer than a name.
        let long = read(&format!(r#"::point {{"box":[1,1,9,9],"label":"a\nb {}"}}"#, "c".repeat(200)));
        let place: Value = serde_json::from_str(long.strip_prefix("::point ").unwrap()).unwrap();
        assert_eq!(place["name"], format!("a b {}", "c".repeat(MOST_NAMED - 4)));
    }

    #[test]
    fn it_is_asked_only_where_the_page_wants_it() {
        assert_eq!(asked("Hello", Who::Claude, ""), "Hello");
        assert_eq!(read("::point {\"box\":[1,1,9,9]}\nHi", "Hello", Who::Claude, "claude-sonnet-5-6"), "Hi");
        for odd in ["{{places}}", "{{places 100}}", "{{places 0 5}}", "{{places a b}}", "{{places 10 10"] {
            assert_eq!(wanted(odd), None, "{odd}");
        }
        let asks = |who, model| asked("Look.\n{{places 2000 1125}}\nWhere?", who, model);
        for (who, model) in [(Who::Claude, ""), (Who::Codex, ""), (Who::Gemini, "gemini-3.8-flash")] {
            let text = asks(who, model);
            assert!(text.starts_with("Look.\nWhere a step") && text.ends_with("\nWhere?"), "{text}");
            assert!(!text.contains("{{") && text.contains("::point {\""), "{text}");
        }
        assert!(asks(Who::Claude, "").contains("[x1, y1, x2, y2]") && !asks(Who::Claude, "").contains("2000"));
        assert!(asks(Who::Codex, "").contains("which is 2000 wide and 1125 tall"));
        assert!(asks(Who::Gemini, "gemini-3.8-flash").contains("\"box_2d\": [y1, x1, y2, x2]"));
    }
}
