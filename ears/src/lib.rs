//! What Nobi hears a voice command with: OpenAI's Whisper "base", run on this
//! computer from the file `scripts/voice/model.py` makes. The sound is a slice
//! in memory; nothing here opens a file but the model, or a connection at all.
//!
//! It is not written down what was said. A short word said into a laptop's
//! microphone comes out of so small a model as nonsense ("Burdur" for "durdur"),
//! while the same model, asked how well each of the phrases it is to listen for
//! fits the sound, picks the right one nearly always. So the phrases are scored
//! (`Ears::hear`): how much likelier the sound makes each than silence does. A
//! sentence that is none of them makes none of them likelier.

pub mod mic;
pub mod turn;

use std::io::Read as _;
use std::path::Path;

use rayon::prelude::*;
use rten::{Model, ModelOptions, NodeId, OpRegistry, Value, ValueOrView};
use rten_gemm::{GemmExecutor, GemmInputA, GemmInputB, GemmOptions};
use rten_simd::SimdOp;
use rten_tensor::prelude::*;
use rten_tensor::{NdTensor, NdTensorView};
use rten_vecmath::SumExpSub;

/// Samples a second of the sound that is listened to.
pub const RATE: usize = 16_000;
/// The longest command, in seconds: what is said later is not heard.
pub const LONGEST: usize = 6;

/// What can be said, as JSON: language → command → its phrases, the one to show first.
pub const PHRASES: &str = include_str!("../phrases.json");

/// Other ways people say the same, which Settings doesn't list, and as "none" what is
/// no command and sounds like one: "don't stop". By language and command, too.
pub const ALSO: &str = include_str!("../also.json");

/// For a question on the island, by language: how the first four of a list are called
/// ("nth"), and how the answer is sent off ("send").
pub const ANSWERS: &str = include_str!("../answers.json");

/// What each of those phrases is worth to the model with nothing said at all, by
/// language: worked out once, by examples/silence.rs, and the same everywhere.
const SILENCE: &str = include_str!("../silence.json");

/// Sound is looked at 100 times a second, in 80 bands.
const HOP: usize = RATE / 100;
const WINDOW: usize = 400;
const BANDS: usize = 80;
const BINS: usize = WINDOW / 2 + 1;

/// Whisper's numbers for what is not a word.
mod token {
    pub const END: i32 = 50_257;
    pub const START: i32 = 50_258;
    pub const WRITE: i32 = 50_359;
    pub const NO_TIMES: i32 = 50_363;
    /// "." "!" "?": a phrase may end with one.
    pub const STOPS: [i32; 3] = [13, 0, 30];

    /// The languages Nobi speaks, by Whisper's number for each.
    pub fn language(code: &str) -> Option<i32> {
        const LANGUAGES: [(&str, i32); 16] = [
            ("en", 50_259),
            ("zh", 50_260),
            ("de", 50_261),
            ("es", 50_262),
            ("ru", 50_263),
            ("ko", 50_264),
            ("fr", 50_265),
            ("ja", 50_266),
            ("pt", 50_267),
            ("tr", 50_268),
            ("pl", 50_269),
            ("nl", 50_271),
            ("it", 50_274),
            ("id", 50_275),
            ("vi", 50_278),
            ("uk", 50_280),
        ];
        let short = code.split('-').next().unwrap_or(code);
        LANGUAGES.iter().find(|(name, _)| *name == short).map(|(_, id)| *id)
    }
}

/// How much of what a phrase is worth to the model in silence is taken off: it
/// has heard some phrases far more often than others, whatever is said now.
/// This and the next one were found with 1700 said commands in 15 languages.
const HABIT: f32 = 0.7;
/// What every word piece makes up for: a long phrase has more to get wrong.
const PIECE: f32 = 0.3;
/// A phrase has to end where the sentence does. "Stop" fits the beginning of "stop raining"
/// as well as it fits "stop"; but there the model expects another word after it, not an end.
/// One said command in eighty has an end so much less likely than the likeliest word (a
/// logarithm), of sentences that only sound like one two in three (synthetic voices, 17
/// languages); what is beyond it counts `ON` times against the phrase.
const OVER: f32 = 1.0;
const ON: f32 = 2.0;
/// Only so many phrases are scored to the end: those whose first piece fits best.
const FINALISTS: usize = 36;
/// The decoder's layers, each with a memory of its own.
const LAYERS: usize = 6;

/// A phrase the way the model writes it: Mandarin in simplified characters, wherever
/// it is spoken. Knows the characters that phrases.json has.
fn written(language: &str, phrase: &str) -> String {
    const SIMPLER: &str = "來来絕绝許许麼么樣样現现況况誰谁嗎吗開开啟启島岛諾诺關关閉闭靜静點点擾扰聲声說说話话暫暂繼继續续裡里過过寫写給给訴诉訊讯個个問问題题設设計计時时專专別别沒没確确認认幹干進进顯显發发謝谢傳传";
    if language != "zh-Hant" {
        return phrase.to_string();
    }
    let simpler = |c: char| {
        let mut pairs = SIMPLER.chars();
        std::iter::from_fn(|| pairs.next().zip(pairs.next())).find(|(from, _)| *from == c).map_or(c, |(_, to)| to)
    };
    phrase.chars().map(simpler).collect()
}

/// Phrases to listen for in one language, as the model spells them.
pub struct Phrases {
    language: i32,
    /// What a phrase stands for, and its word pieces.
    list: Vec<(usize, Vec<i32>)>,
    /// What each is worth with nothing said at all: its first piece, and all of it.
    silent: Vec<(f32, f32)>,
}

pub struct Ears {
    encoder: Model,
    decoder: Model,
    /// The word table: a row of `width` signed bytes and a scale for every word piece.
    rows: Vec<i8>,
    scales: Vec<f32>,
    width: usize,
    words: Words,
    look: Look,
}

/// The model's file, taken apart.
struct Parts {
    width: usize,
    encoder: Vec<u8>,
    decoder: Vec<u8>,
    rows: Vec<u8>,
    scales: Vec<u8>,
    words: Vec<u8>,
}

const MAGIC: &[u8; 8] = b"NOBIEAR1";

fn take_apart(path: &Path) -> Result<Parts, String> {
    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut head = [0u8; 12];
    file.read_exact(&mut head).map_err(|e| e.to_string())?;
    if &head[..8] != MAGIC {
        return Err("not a file of Nobi's".into());
    }
    let said = u32::from_le_bytes([head[8], head[9], head[10], head[11]]) as usize;
    let mut rest = Vec::new();
    file.read_to_end(&mut rest).map_err(|e| e.to_string())?;
    let table: serde_json::Value =
        serde_json::from_slice(rest.get(..said).ok_or("cut short")?).map_err(|e| e.to_string())?;
    // The parts begin at the next multiple of 64 after the header, counted from the file's start.
    let start = (12 + said).div_ceil(64) * 64 - 12;
    let part = |name: &str| -> Result<Vec<u8>, String> {
        let number = |i: usize| table["parts"][name][i].as_u64().map(|n| n as usize);
        let (at, length) = number(0).zip(number(1)).ok_or_else(|| format!("no {name}"))?;
        let range = start.checked_add(at).and_then(|from| Some(from..from.checked_add(length)?)).ok_or("cut short")?;
        rest.get(range).map(<[u8]>::to_vec).ok_or_else(|| "cut short".to_string())
    };
    Ok(Parts {
        width: table["width"].as_u64().ok_or("no width")? as usize,
        encoder: part("encoder")?,
        decoder: part("decoder")?,
        rows: part("rows")?,
        scales: part("scales")?,
        words: part("words")?,
    })
}

/// The operators the two networks are made of, and no others: the rest stays out of the app.
fn operators() -> OpRegistry {
    rten::op_registry!(
        Add,
        Cast,
        Concat,
        Conv,
        Div,
        DynamicQuantizeLinear,
        Erf,
        Gather,
        MatMul,
        MatMulInteger,
        Mul,
        Pow,
        ReduceMean,
        Reshape,
        Shape,
        Slice,
        Softmax,
        Sqrt,
        Sub,
        Transpose,
        Unsqueeze
    )
}

/// The sound as the decoder is given it.
struct Sound {
    keys: Value,
    values: Value,
}

/// What the decoder remembers of the words it has been through: for every layer
/// two tables, a row of the word table's width a word.
struct Memory {
    words: usize,
    tables: Vec<Vec<f32>>,
}

/// How well a phrase fits a sound, in logarithms.
struct Fit {
    /// Its first piece.
    first: f32,
    /// All of it, with an end after it.
    all: f32,
    /// How much less likely that end is than the likeliest word in its place; 0: it is the likeliest.
    end: f32,
}

impl Fit {
    /// What it counts, beside a phrase that is worth `silent` in silence and written in so many `pieces`.
    fn worth(&self, silent: f32, pieces: usize) -> f32 {
        self.all - HABIT * silent + PIECE * pieces as f32 + ON * (self.end + OVER).min(0.0)
    }
}

impl Ears {
    pub fn open(path: &Path) -> Result<Self, String> {
        let parts = take_apart(path)?;
        let options = ModelOptions::with_ops(operators());
        let load = |data: Vec<u8>| options.load(data).map_err(|e| e.to_string());
        let scales: Vec<f32> = parts.scales.as_chunks().0.iter().map(|b| f32::from_le_bytes(*b)).collect();
        if parts.width == 0
            || parts.rows.len() != scales.len() * parts.width
            || scales.len() <= token::NO_TIMES as usize
        {
            return Err("the word table is not whole".into());
        }
        Ok(Self {
            encoder: load(parts.encoder)?,
            decoder: load(parts.decoder)?,
            rows: parts.rows.into_iter().map(|b| b as i8).collect(),
            scales,
            width: parts.width,
            words: Words::read(&parts.words),
            look: Look::new(),
        })
    }

    /// `list` (what a phrase stands for, and the phrase) in `language`, ready
    /// to be listened for; None for a language the model has no number for.
    pub fn learn(&self, language: &str, list: &[(usize, String)]) -> Result<Option<Phrases>, String> {
        let known: serde_json::Value = serde_json::from_str(SILENCE).map_err(|e| e.to_string())?;
        let worth = |phrase: &str| {
            let two = known.get(language)?.get(phrase)?;
            Some((two[0].as_f64()? as f32, two[1].as_f64()? as f32))
        };
        let Some(mut phrases) = self.spelled(language, list) else { return Ok(None) };
        let all: Vec<Option<(f32, f32)>> = list.iter().map(|(_, phrase)| worth(phrase)).collect();
        // The words of a question's options are nobody's to know beforehand: they are looked at here.
        let new: Vec<(usize, String)> =
            list.iter().zip(&all).filter(|(_, worth)| worth.is_none()).map(|(phrase, _)| phrase.clone()).collect();
        let mut looked = match self.spelled(language, &new).filter(|_| !new.is_empty()) {
            Some(new) => self.in_silence(&new)?.into_iter(),
            None => Vec::new().into_iter(),
        };
        phrases.silent = all.into_iter().map(|worth| worth.or_else(|| looked.next()).unwrap_or_default()).collect();
        Ok(Some(phrases))
    }

    fn spelled(&self, language: &str, list: &[(usize, String)]) -> Option<Phrases> {
        // Chinese and Japanese are written without spaces, also before the first word.
        let spaced = !language.starts_with("zh") && !language.starts_with("ja");
        let list =
            list.iter().map(|(what, phrase)| (*what, self.words.spell(&written(language, phrase), spaced))).collect();
        Some(Phrases { language: token::language(language)?, list, silent: Vec::new() })
    }

    /// What each of `list` is worth with nothing said at all: its first piece, and all of it.
    pub fn silence(&self, language: &str, list: &[(usize, String)]) -> Result<Option<Vec<(f32, f32)>>, String> {
        self.spelled(language, list).map(|phrases| self.in_silence(&phrases)).transpose()
    }

    fn in_silence(&self, phrases: &Phrases) -> Result<Vec<(f32, f32)>, String> {
        // Not nothing at all, which no microphone gives: a hiss one can't hear.
        let mut seed = 1u32;
        let hiss: Vec<f32> = (0..2 * RATE)
            .map(|_| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                ((seed >> 16) as f32 / 32_768.0 - 1.0) * 1.7e-3
            })
            .collect();
        let fits = self.score(&self.listen(&hiss)?, phrases, usize::MAX)?;
        Ok(fits.into_iter().map(|fit| (fit.first, fit.all)).collect())
    }

    /// The meanings by how well they fit `sound` (16 000 samples a second, −1 to 1),
    /// the best first. Above 0, that was said; far below, nothing of the kind.
    pub fn hear(&self, sound: &[f32], phrases: &Phrases) -> Result<Vec<(usize, f32)>, String> {
        let sound = self.listen(sound)?;
        let scores = self.score(&sound, phrases, FINALISTS)?;
        let mut ranking: Vec<(usize, f32)> = Vec::new();
        for (((what, pieces), fit), (_, silent)) in phrases.list.iter().zip(&scores).zip(&phrases.silent) {
            let worth = fit.worth(*silent, pieces.len());
            match ranking.iter_mut().find(|(other, _)| other == what) {
                Some((_, most)) => *most = most.max(worth),
                None => ranking.push((*what, worth)),
            }
        }
        ranking.sort_by(|a, b| b.1.total_cmp(&a.1));
        Ok(ranking)
    }

    fn listen(&self, sound: &[f32]) -> Result<Sound, String> {
        let bands = self.look.at(sound, LONGEST * 100);
        let names = ids(&self.encoder, &["mel"])?;
        let wanted = ids(&self.encoder, &["n_layer_cross_k", "n_layer_cross_v"])?;
        let mut out =
            self.encoder.run(vec![(names[0], bands.into())], &wanted, None).map_err(|e| e.to_string())?.into_iter();
        let (keys, values) = out.next().zip(out.next()).ok_or("the encoder said nothing")?;
        Ok(Sound { keys, values })
    }

    /// The decoder after each word of each of `texts` (all as long as the longest,
    /// the rest filled up), a row of `width` numbers a word, and what it remembers
    /// then of the first of them. `before`: what was said before each.
    fn decode(&self, sound: &Sound, texts: &[&[i32]], before: &Memory) -> Result<(NdTensor<f32, 3>, Memory), String> {
        let (many, long, width) = (texts.len(), texts.iter().map(|t| t.len()).max().unwrap_or(0), self.width);
        let all = before.words + long;
        let mut vectors = vec![0f32; many * long * width];
        for (at, vector) in vectors.chunks_exact_mut(width).enumerate() {
            let word = texts[at / long].get(at % long).copied().unwrap_or(token::END);
            let (row, scale) = self.row(word as usize);
            unpack(row, scale, vector);
        }
        // A word looks back, never ahead.
        let mask: Vec<f32> = (0..long * all)
            .map(|at| if at % all > before.words + at / all { f32::NEG_INFINITY } else { 0.0 })
            .collect();
        let node = |name: &str| self.decoder.node_id(name).map_err(|e| e.to_string());
        let mut inputs: Vec<(NodeId, ValueOrView)> = vec![
            (node("vectors")?, NdTensor::from_data([many, long, width], vectors).into()),
            (node("mask")?, NdTensor::from_data([long, all], mask).into()),
            (node("offset")?, NdTensor::from_data([1], vec![before.words as i32]).into()),
            (node("n_layer_cross_k")?, sound.keys.as_view().into()),
            (node("n_layer_cross_v")?, sound.values.as_view().into()),
        ];
        let tables = || (0..LAYERS).flat_map(|layer| [format!("k{layer}"), format!("v{layer}")]);
        for (name, table) in tables().zip(&before.tables) {
            let table = NdTensor::from_data([many, before.words, width], table.repeat(many));
            inputs.push((node(&format!("before_{name}"))?, table.into()));
        }
        let mut wanted = vec![node("hidden")?];
        // What it remembers is asked for only where something follows.
        if before.words == 0 {
            for name in tables() {
                wanted.push(node(&format!("after_{name}"))?);
            }
        }
        let out = self.decoder.run(inputs, &wanted, None).map_err(|e| e.to_string())?;
        let mut out = out.into_iter().map(|value| {
            let rows: NdTensor<f32, 3> = value.try_into().map_err(|_| "not a row a word".to_string())?;
            Ok::<_, String>(rows)
        });
        let hidden = out.next().ok_or("the decoder said nothing")??;
        let tables = out.map(|table| table.map(|t| t.to_vec())).collect::<Result<_, _>>()?;
        Ok((hidden, Memory { words: all, tables }))
    }

    fn row(&self, word: usize) -> (&[i8], f32) {
        (&self.rows[word * self.width..(word + 1) * self.width], self.scales[word])
    }

    /// How likely the words `wanted` are after each of `after` (rows of `width`), as
    /// logarithms, a list for each, and last how likely the likeliest word of all is:
    /// what that takes is a look at every word there is.
    fn likely(&self, after: &[Vec<f32>], wanted: &[i32]) -> Vec<Vec<f32>> {
        /// So many rows of the word table are gone through at a time.
        const BLOCK: usize = 512;
        let (words, width) = (self.scales.len(), self.width);
        let after = after.concat();
        let starts: Vec<usize> = (0..words).step_by(BLOCK).collect();
        // How each of a block's words fits each of `after`, and for each of `after` the best
        // fit in the block, with what all of them come to next to that.
        type Block = (Vec<f32>, Vec<(f32, f32)>);
        let blocks: Vec<Block> = starts
            .par_iter()
            .map(|from| {
                let count = BLOCK.min(words - from);
                let mut table = vec![0f32; count * width];
                for (row, word) in table.chunks_exact_mut(width).zip(*from..) {
                    let (bytes, scale) = self.row(word);
                    unpack(bytes, scale, row);
                }
                let fit = products(&after, &table, width);
                let level = |row: &[f32]| {
                    let top = row.iter().copied().fold(f32::NEG_INFINITY, f32::max);
                    (top, SumExpSub::new(row, top).dispatch())
                };
                let levels = fit.chunks_exact(count).map(level).collect();
                (fit, levels)
            })
            .collect();
        let row = |i: usize| -> Vec<f32> {
            let top = blocks.iter().map(|(_, levels)| levels[i].0).fold(f32::NEG_INFINITY, f32::max);
            let all: f32 = blocks.iter().map(|(_, levels)| levels[i].1 * (levels[i].0 - top).exp()).sum();
            let level = top + all.ln();
            let of = |word: usize| {
                let (fit, levels) = &blocks[word / BLOCK];
                fit[i * (fit.len() / levels.len()) + word % BLOCK]
            };
            wanted.iter().map(|word| of(*word as usize) - level).chain([top - level]).collect()
        };
        (0..after.len() / width).map(row).collect()
    }

    /// How well each phrase fits; only the `finalists` most promising are looked at to the end.
    fn score(&self, sound: &Sound, phrases: &Phrases, finalists: usize) -> Result<Vec<Fit>, String> {
        let opening = [token::START, phrases.language, token::WRITE, token::NO_TIMES];
        let nothing = Memory { words: 0, tables: vec![Vec::new(); 2 * LAYERS] };
        let (out, memory) = self.decode(sound, &[&opening], &nothing)?;
        // Every piece any phrase has, and what may come after the last one.
        let mut pieces: Vec<i32> = phrases.list.iter().flat_map(|(_, pieces)| pieces).copied().collect();
        pieces.extend(token::STOPS.iter().chain([&token::END]));
        pieces.sort_unstable();
        pieces.dedup();
        let place = |piece: i32| pieces.binary_search(&piece).unwrap_or(0);
        let first = self.likely(&[out.slice((0, opening.len() - 1)).to_vec()], &pieces).remove(0);
        let mut scores: Vec<Fit> = phrases
            .list
            .iter()
            .map(|(_, pieces)| pieces.first().map_or(f32::NEG_INFINITY, |p| first[place(*p)]))
            // Left out: worth nothing. (`worth` adds what a phrase is worth in silence, which is a lot for a long one.)
            .map(|first| Fit { first, all: f32::NEG_INFINITY, end: 0.0 })
            .collect();
        let mut order: Vec<usize> = (0..phrases.list.len()).filter(|i| !phrases.list[*i].1.is_empty()).collect();
        let promise = |i: usize| scores[i].first - HABIT * phrases.silent.get(i).map_or(0.0, |s| s.0);
        order.sort_by(|a, b| promise(*b).total_cmp(&promise(*a)));
        order.truncate(finalists);
        // Short ones go together, so that none is filled up to a long one's length.
        order.sort_by_key(|i| phrases.list[*i].1.len());
        // The same beginning gives the same row: each is looked at once.
        let mut asked: Vec<&[i32]> = Vec::new();
        let mut rows: Vec<Vec<f32>> = Vec::new();
        for some in order.chunk_by(|a, b| phrases.list[*a].1.len().div_ceil(3) == phrases.list[*b].1.len().div_ceil(3))
        {
            for some in some.chunks(32) {
                let texts: Vec<&[i32]> = some.iter().map(|i| phrases.list[*i].1.as_slice()).collect();
                let (out, _) = self.decode(sound, &texts, &memory)?;
                for (at, text) in texts.iter().enumerate() {
                    for end in 1..=text.len() {
                        if !asked.contains(&&text[..end]) {
                            asked.push(&text[..end]);
                            rows.push(out.slice((at, end - 1)).to_vec());
                        }
                    }
                }
            }
        }
        if rows.is_empty() {
            return Ok(scores);
        }
        let likely = self.likely(&rows, &pieces);
        for i in order {
            let text = phrases.list[i].1.as_slice();
            let after = |end: usize| &likely[asked.iter().position(|a| *a == &text[..end]).unwrap_or(0)];
            let sum: f32 = (1..text.len()).map(|at| after(at)[place(text[at])]).sum();
            let last = after(text.len());
            let ends = token::STOPS.iter().chain([&token::END]).map(|t| last[place(*t)]).fold(f32::MIN, f32::max);
            scores[i].all = scores[i].first + sum + ends;
            scores[i].end = ends - last[pieces.len()];
        }
        Ok(scores)
    }
}

fn ids(model: &Model, names: &[&str]) -> Result<Vec<NodeId>, String> {
    names.iter().map(|name| model.node_id(name).map_err(|e| e.to_string())).collect()
}

/// Every row of `a` times every row of `b`, all of them `long` numbers: a row for each of `a`'s.
fn products(a: &[f32], b: &[f32], long: usize) -> Vec<f32> {
    let (rows, columns) = (a.len() / long, b.len() / long);
    let mut out = vec![0f32; rows * columns];
    let a = NdTensorView::from_data([rows, long], a);
    let b = NdTensorView::from_data([columns, long], b);
    let done = GemmExecutor::<f32>::new().gemm(
        &mut out,
        GemmInputA::Unpacked(a),
        GemmInputB::Unpacked(b.transposed()),
        GemmOptions::default(),
    );
    // It can only say that the sizes don't fit, which they do.
    debug_assert!(done.is_ok(), "{done:?}");
    out
}

/// A row of the word table as the numbers it stands for.
fn unpack(bytes: &[i8], scale: f32, out: &mut [f32]) {
    for (o, b) in out.iter_mut().zip(bytes) {
        *o = f32::from(*b) * scale;
    }
}

/// Whisper's word pieces, and how a phrase is put together from them.
struct Words {
    /// The number of every piece: the lower it is, the earlier it was joined.
    number: std::collections::HashMap<Vec<u8>, i32>,
}

impl Words {
    fn read(data: &[u8]) -> Self {
        let mut number = std::collections::HashMap::new();
        let mut at = 0;
        while let Some(length) = data.get(at).map(|n| usize::from(*n)) {
            let Some(piece) = data.get(at + 1..at + 1 + length) else { break };
            number.insert(piece.to_vec(), number.len() as i32);
            at += 1 + length;
        }
        Self { number }
    }

    /// The pieces of `phrase`, as the model writes it: a space before each word
    /// (`spaced`: also the first), and in a word the two neighbours that belong
    /// together most, joined until no two do.
    fn spell(&self, phrase: &str, spaced: bool) -> Vec<i32> {
        let mut out = Vec::new();
        for word in cut(phrase, spaced) {
            let mut pieces: Vec<Vec<u8>> = word.bytes().map(|b| vec![b]).collect();
            while let Some((at, joined)) = pieces
                .windows(2)
                .enumerate()
                .filter_map(|(i, two)| {
                    let joined = two.concat();
                    self.number.get(&joined).map(|n| (*n, i, joined))
                })
                .min()
                .map(|(_, i, joined)| (i, joined))
            {
                pieces[at] = joined;
                pieces.remove(at + 1);
            }
            out.extend(pieces.iter().filter_map(|p| self.number.get(p)));
        }
        out
    }
}

/// A phrase cut where the model's own spelling begins anew: letters, digits and
/// everything else apart, each with the space before it.
fn cut(phrase: &str, spaced: bool) -> Vec<String> {
    let kind = |c: char| {
        if c.is_alphabetic() {
            0
        } else if c.is_numeric() {
            1
        } else {
            2
        }
    };
    let mut out: Vec<String> = Vec::new();
    let mut last = None;
    for c in format!("{}{}", if spaced { " " } else { "" }, phrase.trim()).chars() {
        if c == ' ' {
            out.push(" ".into());
            last = None;
            continue;
        }
        let fresh = last.is_some_and(|k| k != kind(c)) || out.is_empty();
        if fresh {
            out.push(String::new());
        }
        if let Some(word) = out.last_mut() {
            word.push(c);
        }
        last = Some(kind(c));
    }
    out
}

/// The picture of a sound the model looks at: how loud each band is, a
/// hundredth of a second at a time.
struct Look {
    /// For every bin, the two waves it is measured with, already windowed, one after the other.
    waves: Vec<f32>,
    /// For every band, the bins it is made of and how much of each.
    bands: Vec<Vec<(usize, f32)>>,
}

impl Look {
    fn new() -> Self {
        use std::f64::consts::TAU;
        let window = |i: usize| 0.5 - 0.5 * (TAU * i as f64 / WINDOW as f64).cos();
        let waves = (0..2 * BINS)
            .flat_map(|wave| (0..WINDOW).map(move |i| (wave, i)))
            .map(|(wave, i)| {
                let turn = TAU * ((wave / 2 * i) % WINDOW) as f64 / WINDOW as f64;
                ((if wave % 2 == 0 { turn.cos() } else { turn.sin() }) * window(i)) as f32
            })
            .collect();
        // Slaney's scale: even steps to 1000 Hz, even ratios above it.
        let ratio = 6.4f64.ln() / 27.0;
        let to_hertz = |m: f64| if m < 15.0 { m * 200.0 / 3.0 } else { 1000.0 * ((m - 15.0) * ratio).exp() };
        let top = 15.0 + (RATE as f64 / 2.0 / 1000.0).ln() / ratio;
        let edge = |i: usize| to_hertz(top * i as f64 / (BANDS + 1) as f64);
        let bands = (0..BANDS)
            .map(|band| {
                let (low, middle, high) = (edge(band), edge(band + 1), edge(band + 2));
                (0..BINS)
                    .filter_map(|bin| {
                        let hertz = (bin * RATE / WINDOW) as f64;
                        let rise = ((hertz - low) / (middle - low)).min((high - hertz) / (high - middle));
                        (rise > 0.0).then_some((bin, (rise * 2.0 / (high - low)) as f32))
                    })
                    .collect()
            })
            .collect();
        Self { waves, bands }
    }

    /// `sound` and silence after it, `frames` hundredths of a second in all.
    fn at(&self, sound: &[f32], frames: usize) -> NdTensor<f32, 3> {
        let long = frames * HOP;
        // Half a window before and after, mirrored.
        let half = WINDOW / 2;
        let mut padded = vec![0f32; long + WINDOW];
        let heard = sound.len().min(long);
        padded[half..half + heard].copy_from_slice(&sound[..heard]);
        for i in 0..half {
            padded[half - 1 - i] = padded[half + 1 + i];
            padded[half + long + i] = padded[half + long - 2 - i];
        }
        // Nothing but silence comes after so many of them.
        let loud = (heard + half).div_ceil(HOP).min(frames);
        let pieces: Vec<f32> = (0..loud).flat_map(|at| &padded[at * HOP..at * HOP + WINDOW]).copied().collect();
        let waves = products(&pieces, &self.waves, WINDOW);
        let mut out = NdTensor::full([1, BANDS, frames], -10.0);
        let mut top = -10.0f32;
        for (frame, waves) in waves.as_chunks::<{ 2 * BINS }>().0.iter().enumerate() {
            let power: Vec<f32> = waves.as_chunks().0.iter().map(|[a, b]| a * a + b * b).collect();
            for (band, parts) in self.bands.iter().enumerate() {
                let loud = parts.iter().map(|(bin, w)| power[*bin] * w).sum::<f32>().max(1e-10).log10();
                out[[0, band, frame]] = loud;
                top = top.max(loud);
            }
        }
        for v in out.iter_mut() {
            *v = (v.max(top - 8.0) + 4.0) / 4.0;
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A word table as the file has one: every letter, then what was joined, the likeliest first.
    fn words(joined: &[&str]) -> Words {
        let mut data = Vec::new();
        for byte in 0..=255u8 {
            data.extend([1, byte]);
        }
        for piece in joined {
            data.push(piece.len() as u8);
            data.extend(piece.bytes());
        }
        Words::read(&data)
    }

    fn spelled(words: &Words, phrase: &str, spaced: bool) -> Vec<String> {
        let name = |n: &i32| words.number.iter().find(|(_, m)| *m == n).unwrap().0.clone();
        words.spell(phrase, spaced).iter().map(|n| String::from_utf8_lossy(&name(n)).into_owned()).collect()
    }

    #[test]
    fn a_phrase_is_put_together_as_the_model_writes_it() {
        let words = words(&["ur", "Du", " Du", "du", "dur", " dur", "rd", "ab", " a"]);
        // What comes first in the table is joined first: "ur", not "Du".
        assert_eq!(spelled(&words, "Durdur", true), [" ", "D", "ur", "dur"]);
        assert_eq!(spelled(&words, "Du dur", true), [" Du", " dur"]);
        assert_eq!(spelled(&words, "Du", false), ["Du"], "no space where the language has none");
        assert_eq!(cut("Claude'a yaz 25", true), [" Claude", "'", "a", " yaz", " 25"]);
    }

    #[test]
    fn a_tone_is_loud_where_it_belongs() {
        let tone = |hertz: f32| -> Vec<f32> {
            (0..RATE).map(|i| (std::f32::consts::TAU * hertz * i as f32 / RATE as f32).sin() * 0.3).collect()
        };
        let loudest = |sound: &[f32]| -> usize {
            let seen = Look::new().at(sound, 200);
            assert_eq!(seen.shape(), [1, BANDS, 200]);
            (0..BANDS).max_by(|a, b| seen[[0, *a, 50]].total_cmp(&seen[[0, *b, 50]])).unwrap()
        };
        // 440 Hz lies in the even steps of 66 2/3 Hz less a third, 3000 Hz far above them.
        let (low, high) = (loudest(&tone(440.0)), loudest(&tone(3000.0)));
        assert!((9..=12).contains(&low), "{low}");
        assert!((48..=56).contains(&high), "{high}");
        // A second of sound, then silence: quieter there than anywhere in the tone.
        let seen = Look::new().at(&tone(440.0), 200);
        assert!(seen[[0, low, 150]] < seen[[0, low, 50]] - 1.0);
    }

    #[test]
    fn a_phrase_counts_for_less_where_the_sentence_goes_on() {
        let worth = |end: f32| Fit { first: -2.0, all: -5.0, end }.worth(-10.0, 3);
        assert_eq!(worth(0.0), worth(-OVER), "an end is nearly as likely as anything");
        assert!((worth(0.0) - worth(-OVER - 2.0) - 2.0 * ON).abs() < 1e-4, "another word is far likelier");
    }

    #[test]
    fn what_silence_makes_of_every_phrase_is_known() {
        let silence: serde_json::Value = serde_json::from_str(SILENCE).unwrap();
        for list in [PHRASES, ALSO] {
            let said: serde_json::Value = serde_json::from_str(list).unwrap();
            for (language, commands) in said.as_object().unwrap() {
                for phrase in commands.as_object().unwrap().values().flat_map(|p| p.as_array().unwrap()) {
                    let two = &silence[language][phrase.as_str().unwrap()];
                    assert!(two[0].is_f64() && two[1].is_f64(), "{language}: {phrase}: run examples/silence.rs again");
                }
            }
        }
    }

    #[test]
    fn mandarin_is_spelled_in_the_characters_the_model_writes() {
        assert_eq!(written("zh-Hant", "開啟設定"), "开启设定");
        assert_eq!(written("ja", "設定を開いて"), "設定を開いて", "Japanese has characters of its own");
        let phrases = |language: &str| -> Vec<String> {
            let lists = [PHRASES, ALSO].map(|list| serde_json::from_str::<serde_json::Value>(list).unwrap());
            let commands = lists.iter().flat_map(|all| all[language].as_object().unwrap().values());
            commands.flat_map(|p| p.as_array().unwrap()).map(|p| p.as_str().unwrap().to_string()).collect()
        };
        // A character the mainland's phrases don't have has another form there, or is one of these.
        let known: String = phrases("zh-Hans").concat() + "定";
        for phrase in phrases("zh-Hant") {
            let changed = |c: char| written("zh-Hant", &c.to_string()) != c.to_string();
            let strange = phrase.chars().find(|c| !c.is_ascii() && !known.contains(*c) && !changed(*c));
            assert_eq!(strange, None, "{phrase}: how does the model write this one?");
        }
    }

    #[test]
    fn a_file_that_is_not_whole_is_refused() {
        let path = std::env::temp_dir().join(format!("nobi-ears-{}", std::process::id()));
        for bytes in [&b""[..], b"something else", b"NOBIEAR1\xff\xff\xff\xff{}", b"NOBIEAR1\x02\0\0\0{}"] {
            std::fs::write(&path, bytes).unwrap();
            assert!(Ears::open(&path).is_err(), "{bytes:?}");
        }
        let _ = std::fs::remove_file(&path);
        assert!(Ears::open(&path).is_err(), "no file at all");
    }

    #[test]
    fn every_language_of_nobis_is_one_the_model_knows() {
        let all: serde_json::Value = serde_json::from_str(PHRASES).unwrap();
        for (language, commands) in all.as_object().unwrap() {
            assert!(token::language(language).is_some(), "{language}");
            for (command, phrases) in commands.as_object().unwrap() {
                assert!(phrases.as_array().is_some_and(|p| p.len() >= 2), "{language}: {command}");
            }
        }
    }

    /// With the model's file in NOBI_EARS and a list of sounds in NOBI_CLIPS
    /// (`[["file.wav", "en", "stop"], …]`; "" for what is no command):
    /// voice-model.yml has each system's own voices say them (scripts/voice/clips.mjs).
    #[test]
    #[ignore = "needs the model and sounds to listen to"]
    fn it_hears_what_was_said() {
        let ears = Ears::open(std::env::var("NOBI_EARS").unwrap().as_ref()).unwrap();
        let clips: Vec<(String, String, String)> =
            serde_json::from_str(&std::fs::read_to_string(std::env::var("NOBI_CLIPS").unwrap()).unwrap()).unwrap();
        let all: serde_json::Value = serde_json::from_str(PHRASES).unwrap();
        // By language: how many there were, how many were taken for another, and how long they took.
        let mut tally = std::collections::BTreeMap::<&str, (usize, usize, u128)>::new();
        for (file, language, want) in &clips {
            let commands = all[language].as_object().unwrap();
            let list: Vec<(usize, String)> = commands
                .values()
                .enumerate()
                .flat_map(|(i, ps)| ps.as_array().unwrap().iter().map(move |p| (i, p.as_str().unwrap().to_string())))
                .collect();
            let phrases = ears.learn(language, &list).unwrap().unwrap();
            let wav = std::fs::read(file).unwrap();
            // 16 bits a sample, 16 000 a second, one channel; the sound is what follows "data".
            let at = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
            let sound: Vec<f32> =
                wav[at..].as_chunks().0.iter().map(|b| f32::from(i16::from_le_bytes(*b)) / 32_768.0).collect();
            let start = std::time::Instant::now();
            let heard = ears.hear(&sound, &phrases).unwrap();
            let took = start.elapsed().as_millis();
            let best = commands.keys().nth(heard[0].0).unwrap();
            let got = if heard[0].1 >= 0.0 { best.as_str() } else { "" };
            let (many, wrong, all) = tally.entry(language).or_default();
            *many += 1;
            *all += took;
            if got != want {
                *wrong += 1;
                println!("{file}: {want:?}, heard {best} at {:.1}", heard[0].1);
            }
        }
        let (mut many, mut wrong) = (0, 0);
        for (language, (n, bad, took)) in &tally {
            println!("{language}: {} of {n} right, {} ms each", n - bad, took / *n as u128);
            many += n;
            wrong += bad;
        }
        assert!(many > 0 && wrong * 8 <= many, "{wrong} of {many} were not heard right");
    }
}
