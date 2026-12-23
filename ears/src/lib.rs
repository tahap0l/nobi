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

use rten::{Model, ModelOptions, NodeId, OpRegistry, Value, ValueOrView};
use rten_tensor::prelude::*;
use rten_tensor::{NdTensor, Tensor};

/// Samples a second of the sound that is listened to.
pub const RATE: usize = 16_000;
/// The longest command, in seconds: what is said later is not heard.
pub const LONGEST: usize = 6;

/// What can be said, as JSON: language → command → its phrases, the one to show first.
pub const PHRASES: &str = include_str!("../phrases.json");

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
/// Only so many phrases are scored to the end: those whose first piece fits best.
const FINALISTS: usize = 28;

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
        ConstantOfShape,
        Conv,
        Div,
        DynamicQuantizeLinear,
        Equal,
        Erf,
        Expand,
        Gather,
        Identity,
        MatMul,
        MatMulInteger,
        Mul,
        Neg,
        Pow,
        Range,
        ReduceMean,
        Reshape,
        ScatterND,
        Shape,
        Slice,
        Softmax,
        Sqrt,
        Sub,
        Transpose,
        Unsqueeze,
        Where
    )
}

/// The sound as the decoder is given it.
struct Sound {
    keys: Value,
    values: Value,
}

impl Ears {
    pub fn open(path: &Path) -> Result<Self, String> {
        let parts = take_apart(path)?;
        let options = ModelOptions::with_ops(operators());
        let load = |data: Vec<u8>| options.load(data).map_err(|e| e.to_string());
        let scales: Vec<f32> =
            parts.scales.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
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
        // Chinese and Japanese are written without spaces, also before the first word.
        let spaced = !language.starts_with("zh") && !language.starts_with("ja");
        let Some(language) = token::language(language) else { return Ok(None) };
        let list = list.iter().map(|(what, phrase)| (*what, self.words.spell(phrase, spaced))).collect();
        let mut phrases = Phrases { language, list, silent: Vec::new() };
        // Not nothing at all, which no microphone gives: a hiss one can't hear.
        let mut seed = 1u32;
        let hiss: Vec<f32> = (0..2 * RATE)
            .map(|_| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                ((seed >> 16) as f32 / 32_768.0 - 1.0) * 1.7e-3
            })
            .collect();
        let sound = self.listen(&hiss)?;
        phrases.silent = self.score(&sound, &phrases, usize::MAX)?;
        Ok(Some(phrases))
    }

    /// The meanings by how well they fit `sound` (16 000 samples a second, −1 to 1),
    /// the best first. Above 0, that was said; far below, nothing of the kind.
    pub fn hear(&self, sound: &[f32], phrases: &Phrases) -> Result<Vec<(usize, f32)>, String> {
        let sound = self.listen(sound)?;
        let scores = self.score(&sound, phrases, FINALISTS)?;
        let mut ranking: Vec<(usize, f32)> = Vec::new();
        for (((what, pieces), (_, score)), (_, silent)) in phrases.list.iter().zip(&scores).zip(&phrases.silent) {
            let worth = score - HABIT * silent + PIECE * pieces.len() as f32;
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

    /// The decoder after each word of each of `texts` (all as long as the
    /// longest, the rest filled up): a row of `width` numbers a word.
    fn decode(&self, sound: &Sound, texts: &[Vec<i32>]) -> Result<Tensor<f32>, String> {
        let (many, long, width) = (texts.len(), texts.iter().map(Vec::len).max().unwrap_or(0), self.width);
        let mut numbers = NdTensor::<i32, 2>::full([many, long], token::END);
        let mut vectors = NdTensor::<f32, 3>::zeros([many, long, width]);
        for (i, text) in texts.iter().enumerate() {
            for j in 0..long {
                let word = text.get(j).copied().unwrap_or(token::END);
                numbers[[i, j]] = word;
                let (row, scale) = self.row(word as usize);
                for (k, v) in row.iter().enumerate() {
                    vectors[[i, j, k]] = f32::from(*v) * scale;
                }
            }
        }
        // It writes what it has seen so far into these; nothing has come before.
        let seen: Value = NdTensor::<f32, 4>::zeros([6, many, long, width]).into();
        let names = ids(
            &self.decoder,
            &[
                "tokens",
                "in_n_layer_self_k_cache",
                "in_n_layer_self_v_cache",
                "n_layer_cross_k",
                "n_layer_cross_v",
                "offset",
                "vectors",
            ],
        )?;
        let inputs: Vec<(NodeId, ValueOrView)> = vec![
            (names[0], numbers.into()),
            (names[1], seen.as_view().into()),
            (names[2], seen.as_view().into()),
            (names[3], sound.keys.as_view().into()),
            (names[4], sound.values.as_view().into()),
            (names[5], NdTensor::from_data([1], vec![0i32]).into()),
            (names[6], vectors.into()),
        ];
        let wanted = ids(&self.decoder, &["hidden"])?;
        let mut out = self.decoder.run(inputs, &wanted, None).map_err(|e| e.to_string())?;
        out.pop().ok_or("the decoder said nothing")?.try_into().map_err(|_| "not numbers".to_string())
    }

    fn row(&self, word: usize) -> (&[i8], f32) {
        (&self.rows[word * self.width..(word + 1) * self.width], self.scales[word])
    }

    /// How likely every word is after each of `after` (rows of `width`), as logarithms.
    fn likely(&self, after: &[&[f32]]) -> Vec<Vec<f32>> {
        let words = self.scales.len();
        let mut out = vec![vec![0f32; words]; after.len()];
        let workers = std::thread::available_parallelism().map_or(1, usize::from).clamp(1, 6);
        let share = words.div_ceil(workers);
        // Every worker has its own stretch of the word table, for all of `after`.
        let mut stretches: Vec<Vec<&mut [f32]>> = (0..workers).map(|_| Vec::with_capacity(after.len())).collect();
        for row in &mut out {
            for (stretch, piece) in stretches.iter_mut().zip(row.chunks_mut(share)) {
                stretch.push(piece);
            }
        }
        std::thread::scope(|scope| {
            for (i, mut stretch) in stretches.into_iter().enumerate() {
                scope.spawn(move || {
                    let from = i * share;
                    let count = stretch.first().map_or(0, |s| s.len());
                    let mut row = vec![0f32; self.width];
                    for word in 0..count {
                        let (bytes, scale) = self.row(from + word);
                        sums::unpack(bytes, scale, &mut row);
                        for (piece, vector) in stretch.iter_mut().zip(after) {
                            piece[word] = sums::dot(&row, vector);
                        }
                    }
                });
            }
        });
        for row in &mut out {
            let top = row.iter().copied().fold(f32::NEG_INFINITY, f32::max);
            let all: f32 = row.iter().map(|v| v - top).filter(|v| *v > -20.0).map(f32::exp).sum();
            let level = top + all.ln();
            row.iter_mut().for_each(|v| *v -= level);
        }
        out
    }

    fn opening(language: i32) -> Vec<i32> {
        vec![token::START, language, token::WRITE, token::NO_TIMES]
    }

    /// The logarithms of how likely each phrase's first piece is, and all of it with
    /// an end after it; only the `finalists` most promising are looked at to the end.
    fn score(&self, sound: &Sound, phrases: &Phrases, finalists: usize) -> Result<Vec<(f32, f32)>, String> {
        let opening = Self::opening(phrases.language);
        let first = {
            let out = self.decode(sound, std::slice::from_ref(&opening))?;
            let out = out.nd_view::<3>();
            let last: Vec<f32> = out.slice((0, opening.len() - 1)).iter().copied().collect();
            self.likely(&[&last]).remove(0)
        };
        let mut scores: Vec<(f32, f32)> = phrases
            .list
            .iter()
            .map(|(_, pieces)| pieces.first().map_or(f32::NEG_INFINITY, |p| first[*p as usize]))
            // Left out: worth no more than its first piece, less than any that is looked at.
            .map(|begin| (begin, begin - 60.0))
            .collect();
        let mut order: Vec<usize> = (0..phrases.list.len()).filter(|i| !phrases.list[*i].1.is_empty()).collect();
        let promise = |i: usize| scores[i].0 - HABIT * phrases.silent.get(i).map_or(0.0, |s| s.0);
        order.sort_by(|a, b| promise(*b).total_cmp(&promise(*a)));
        order.truncate(finalists);
        for some in order.chunks(32) {
            let texts: Vec<Vec<i32>> =
                some.iter().map(|i| opening.iter().chain(&phrases.list[*i].1).copied().collect()).collect();
            let out = self.decode(sound, &texts)?;
            let out = out.nd_view::<3>();
            // The same beginning gives the same row: each is looked at once.
            let mut asked: Vec<&[i32]> = Vec::new();
            let mut rows: Vec<Vec<f32>> = Vec::new();
            for (at, text) in texts.iter().enumerate() {
                for end in opening.len() + 1..=text.len() {
                    if !asked.contains(&&text[..end]) {
                        asked.push(&text[..end]);
                        rows.push(out.slice((at, end - 1)).iter().copied().collect());
                    }
                }
            }
            let likely = self.likely(&rows.iter().map(Vec::as_slice).collect::<Vec<_>>());
            for (i, text) in some.iter().zip(&texts) {
                let after = |end: usize| &likely[asked.iter().position(|a| *a == &text[..end]).unwrap_or(0)];
                let mut sum = scores[*i].0;
                for (at, piece) in text.iter().enumerate().skip(opening.len() + 1) {
                    sum += after(at)[*piece as usize];
                }
                let last = after(text.len());
                let ends = token::STOPS.iter().chain([&token::END]).map(|t| last[*t as usize]).fold(f32::MIN, f32::max);
                scores[*i].1 = sum + ends;
            }
        }
        Ok(scores)
    }
}

fn ids(model: &Model, names: &[&str]) -> Result<Vec<NodeId>, String> {
    names.iter().map(|name| model.node_id(name).map_err(|e| e.to_string())).collect()
}

/// The sums the word table is gone through with, by the processor's wide
/// instructions where it has them.
mod sums {
    pub fn unpack(bytes: &[i8], scale: f32, out: &mut [f32]) {
        #[cfg(target_arch = "x86_64")]
        if wide() {
            // SAFETY: the processor has just been asked.
            return unsafe { unpack_wide(bytes, scale, out) };
        }
        unpack_any(bytes, scale, out);
    }

    pub fn dot(a: &[f32], b: &[f32]) -> f32 {
        #[cfg(target_arch = "x86_64")]
        if wide() {
            // SAFETY: the processor has just been asked.
            return unsafe { dot_wide(a, b) };
        }
        dot_any::<false>(a, b)
    }

    #[cfg(target_arch = "x86_64")]
    fn wide() -> bool {
        std::arch::is_x86_feature_detected!("avx2") && std::arch::is_x86_feature_detected!("fma")
    }

    #[cfg(target_arch = "x86_64")]
    #[target_feature(enable = "avx2,fma")]
    fn unpack_wide(bytes: &[i8], scale: f32, out: &mut [f32]) {
        unpack_any(bytes, scale, out);
    }

    #[cfg(target_arch = "x86_64")]
    #[target_feature(enable = "avx2,fma")]
    fn dot_wide(a: &[f32], b: &[f32]) -> f32 {
        dot_any::<true>(a, b)
    }

    #[inline(always)]
    fn unpack_any(bytes: &[i8], scale: f32, out: &mut [f32]) {
        for (o, b) in out.iter_mut().zip(bytes) {
            *o = f32::from(*b) * scale;
        }
    }

    /// Sixteen sums side by side, which the compiler makes wide ones of.
    #[inline(always)]
    fn dot_any<const FUSED: bool>(a: &[f32], b: &[f32]) -> f32 {
        let mut sums = [0f32; 16];
        let (a, rest_a) = a.as_chunks::<16>();
        let (b, rest_b) = b.as_chunks::<16>();
        for (a, b) in a.iter().zip(b) {
            for i in 0..16 {
                sums[i] = if FUSED { a[i].mul_add(b[i], sums[i]) } else { sums[i] + a[i] * b[i] };
            }
        }
        sums.iter().sum::<f32>() + rest_a.iter().zip(rest_b).map(|(a, b)| a * b).sum::<f32>()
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
    /// For every bin, the two waves it is measured with, already windowed.
    waves: Vec<([f32; WINDOW], [f32; WINDOW])>,
    /// For every band, the bins it is made of and how much of each.
    bands: Vec<Vec<(usize, f32)>>,
}

impl Look {
    fn new() -> Self {
        use std::f64::consts::TAU;
        let window = |i: usize| 0.5 - 0.5 * (TAU * i as f64 / WINDOW as f64).cos();
        let waves = (0..BINS)
            .map(|bin| {
                let turn = |i: usize| TAU * ((bin * i) % WINDOW) as f64 / WINDOW as f64;
                (
                    std::array::from_fn(|i| (turn(i).cos() * window(i)) as f32),
                    std::array::from_fn(|i| (turn(i).sin() * window(i)) as f32),
                )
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
        let mut out = NdTensor::zeros([1, BANDS, frames]);
        let mut top = f32::NEG_INFINITY;
        let mut power = [0f32; BINS];
        for frame in 0..frames {
            let piece = &padded[frame * HOP..frame * HOP + WINDOW];
            if piece.iter().all(|v| *v == 0.0) {
                (0..BANDS).for_each(|band| out[[0, band, frame]] = -10.0);
                continue;
            }
            for (p, (cos, sin)) in power.iter_mut().zip(&self.waves) {
                *p = sums::dot(piece, cos).powi(2) + sums::dot(piece, sin).powi(2);
            }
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
    fn the_wide_sums_are_the_plain_ones() {
        let a: Vec<f32> = (0..517).map(|i| ((i * 37 % 101) as f32 - 50.0) / 17.0).collect();
        let b: Vec<f32> = (0..517).map(|i| ((i * 53 % 89) as f32 - 44.0) / 23.0).collect();
        let plain: f32 = a.iter().zip(&b).map(|(x, y)| x * y).sum();
        assert!((sums::dot(&a, &b) - plain).abs() < 1e-2, "{} {plain}", sums::dot(&a, &b));
        let (bytes, mut out) = ([-127i8, 0, 3, 127], [0f32; 4]);
        sums::unpack(&bytes, 0.5, &mut out);
        assert_eq!(out, [-63.5, 0.0, 1.5, 63.5]);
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
    /// (`[["file.wav", "en", "stop"], …]`; "" for what is no command): the voice
    /// workflow has each system's own voice say them.
    #[test]
    #[ignore = "needs the model and sounds to listen to"]
    fn it_hears_what_was_said() {
        let ears = Ears::open(std::env::var("NOBI_EARS").unwrap().as_ref()).unwrap();
        let clips: Vec<(String, String, String)> =
            serde_json::from_str(&std::fs::read_to_string(std::env::var("NOBI_CLIPS").unwrap()).unwrap()).unwrap();
        let all: serde_json::Value = serde_json::from_str(PHRASES).unwrap();
        let mut wrong = Vec::new();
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
                wav[at..].chunks_exact(2).map(|b| f32::from(i16::from_le_bytes([b[0], b[1]])) / 32_768.0).collect();
            let start = std::time::Instant::now();
            let heard = ears.hear(&sound, &phrases).unwrap();
            let best = commands.keys().nth(heard[0].0).unwrap();
            let got = if heard[0].1 >= 0.0 { best.as_str() } else { "" };
            println!("{file}: {want:?} → {best} {:.1}, {} ms", heard[0].1, start.elapsed().as_millis());
            if got != want {
                wrong.push(file);
            }
        }
        assert!(wrong.is_empty(), "{wrong:?}");
    }
}
