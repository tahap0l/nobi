// What the mascot says to what is said to it (src/core/chat.ts): who answers, what it may know, and what it never does.
// With lines made up here, so that every word can be told apart; those it really has are chat-lines.test.mjs's.

import assert from "node:assert/strict";
import test from "node:test";

const { Chat, howWent, mark } = await import("../src/core/chat.ts");
const { learnWords } = await import("../src/core/chat-words.ts");
const { POOLS, WORDS } = await import("../src/core/chat-lines.ts");
const { factsWorth, readFacts, NO_FACTS } = await import("../src/core/chat-facts.ts");

await learnWords("tr");

/** Every pool says its own name, twice, and its slots. */
function lines(more = {}) {
  const all = Object.fromEntries(Object.entries(POOLS).map(([name, { slots }]) => {
    const has = slots ? ` ${slots.split(" ").map((slot) => `{${slot}}`).join(" ")}` : "";
    return [name, name.startsWith("ask.") || name.endsWith(".ask") ? [`[${name}] a${has}?`, `[${name}] b${has}?`] : [`[${name}] a${has}.`, `[${name}] b${has}.`, ...(slots === "name" ? [`[${name}] c.`] : [])]];
  }));
  return { words: Object.fromEntries(WORDS.map((word) => [word, word])), crisis: ["one", "two", "three"], all: { ...all, "did.preen": ["[did.preen] a."] }, ...more };
}
const FACTS = { ...NO_FACTS, longMs: null, longText: "", waitsText: "", song: null, timer: null, next: null, hasDay: false, sky: null, degrees: "", hats: 0 };
const NOON = new Date(2026, 11, 26, 12, 30);
const around = (more = {}, facts = {}) => ({
  lang: "en", lines: lines(), theme: "owl", at: NOON, mood: "calm", did: null, felt: null, name: "", clock: "12:30", day: "Saturday", asks: false,
  listed: (names, left) => names.join(" + ") + (left > 0 ? ` +${left}` : ""), ...more, facts: { ...FACTS, ...facts },
});
/** Numbers one after the other, and the last one from then on. */
const dice = (...all) => () => (all.length > 1 ? all.shift() : all[0]);
const chat = (...numbers) => new Chat({ said: [], met: "2026-11-26" }, () => {}, dice(...(numbers.length ? numbers : [0.99])));
const pools = (reply) => reply.parts.map((part) => /\[([^\]]+)\]/.exec(part)?.[1] ?? part);
const say = (c, line, a = around()) => pools(c.answer(line, a));

test("what is said to it is answered by it, whoever else is there", () => {
  const c = chat();
  for (const [line, pool] of [["how are you", "how"], ["i love you", "love"], ["tell me a joke", "joke"], ["who are you", "who"], ["what time is it", "time"], ["thanks", "thanks"], ["you're stupid", "insult"]]) {
    assert.equal(c.takes(line, "en", [], 0, true), "mine", line);
    assert.equal(say(chat(), line)[0], pool, line);
  }
  assert.equal(c.takes("i am exhausted after that meeting", "en", [], 0, true), "maybe");
  assert.equal(c.takes("i am exhausted after that meeting", "en", [], 0, false), "mine");
  assert.equal(c.takes("how do I center a div", "en", [], 0, false), null);
  // Who is sad is not handed on to anybody because only one word says so.
  assert.equal(c.takes("work was so awful, i cried", "en", [], 0, true), "mine");
});

test("the body goes along", () => {
  for (const [line, gesture, felt] of [["hi", "greeting", "greeting"], ["good night", "farewell", "farewell"], ["i love you", "thanks", "kind"], ["good job", "thanks", "praise"], ["you're an idiot", "shrug", "harsh"], ["i'm sad", "soft", "talk"], ["tell me a joke", "joke", "asked"]]) {
    const reply = chat().answer(line, around());
    assert.deepEqual([reply.gesture, reply.felt], [gesture, felt], line);
  }
});

test("it asks back, takes up the answer, and doesn't ask twice in a row", () => {
  const c = chat(0.5);
  assert.deepEqual(say(c, "how are you"), ["how", "ask.how"]);
  assert.equal(c.takes("not bad", "en", [], 0, true), "mine");
  assert.deepEqual(say(c, "not bad"), ["okay"]);
  const d = chat(0.5);
  say(d, "how are you");
  assert.deepEqual(say(d, "exhausted"), ["tired"], "that is more than bad");
  const e = chat(0.5);
  say(e, "hi");
  assert.deepEqual(say(e, "good, and you?"), ["how"], "it says how it is, and leaves it at that");
  // Something else altogether is answered as that.
  const f = chat(0.5);
  say(f, "how are you");
  assert.deepEqual(say(f, "tell me a joke"), ["joke"]);
  assert.equal(f.takes("why is the sky blue", "en", [], 0, false), null);
  // Nobody asked, and they say it all the same.
  const g = chat(0.99);
  say(g, "how are you");
  assert.deepEqual([say(g, "not bad"), say(chat(0.99), "i'm fine"), g.takes("i'm fine", "en", [], 0, true)], [["okay"], ["good"], "mine"]);
});

test("a yes to a game is a game, and to a trick a trick", () => {
  const offering = (bored) => around({ lines: { ...lines(), all: { ...lines().all, bored: [bored] } } });
  const c = chat();
  const first = c.answer("i'm bored", offering("Shall we play a game?"));
  assert.deepEqual(first.offers, [{ do: "trick" }, { do: "say", line: "let's play" }]);
  assert.deepEqual(say(c, "yes"), ["game.which"]);
  const d = chat();
  say(d, "i'm bored", offering("Shall I do my trick?"));
  assert.equal(d.answer("yes", around()).does, "trick");
  // "How are you" – "fine": it doesn't ask how they are a second time.
  for (let i = 0; i < 200; i++) {
    const e = new Chat({ said: [], met: "x" });
    say(e, "how are you");
    assert.ok(!say(e, "fine").includes("ask.how"));
  }
});

test("it talks more only after a yes to that", () => {
  const c = chat();
  const does = (line) => c.answer(line, around()).does;
  assert.equal(does("talk more"), undefined);
  assert.equal(does("yes"), "chatty");
  assert.equal(does("yes"), undefined, "once");
  does("talk more");
  assert.equal(does("no"), undefined);
});

test("told to be quiet, or sleepy, it asks nothing", () => {
  const c = chat(0.5);
  c.hush();
  assert.deepEqual(say(c, "how are you"), ["how"]);
  assert.deepEqual(say(chat(0.5), "how are you", around({ mood: "sleepy" })), ["how"]);
});

test("somebody who is sad gets no joke, no question and no news, for a while", () => {
  const c = chat(0.5);
  const busy = around({}, { done: [{ name: "shop", failed: false }], song: "Night Watch" });
  const first = c.answer("i'm sad", busy);
  assert.deepEqual([pools(first), first.offers, first.gesture], [["sad"], [], "soft"]);
  // Whatever they write on is read, and is nobody else's.
  assert.equal(c.takes("it was a long year", "en", [], NOON.getTime(), true), "mine");
  assert.deepEqual(say(c, "it was a long year", busy), ["more"]);
  assert.deepEqual(say(c, "no", busy), ["more"]);
  assert.deepEqual(say(c, "hello", busy), ["hi"], "no question behind it");
  assert.deepEqual(c.answer("i'm bored", busy).offers, [], "and no trick");
  // A question is a question all the same.
  assert.equal(c.takes("how do i sleep better", "en", [], NOON.getTime(), true), null);
  const later = around({ at: new Date(NOON.getTime() + 31 * 60_000) });
  assert.deepEqual(say(c, "how are you", later), ["how", "ask.how"]);
  // Laughing, they are not sad any more.
  const d = chat(0.5);
  say(d, "i'm sad");
  say(d, "hahaha");
  assert.deepEqual(say(d, "how are you"), ["how", "ask.how"]);
});

test("a day of theirs has its word at once if it is today, and else the offer of a note", () => {
  const c = chat();
  const told = c.mention("exam", false, around());
  assert.deepEqual([pools(told), told.offers, told.gesture], [["day.told"], [{ do: "note" }], "yes"]);
  for (const [kind, pool] of [["exam", "day.luck"], ["meeting", "day.luck"], ["trip", "day.trip"], ["birthday", "day.birthday"], ["party", "day.party"], ["move", "day.move"]]) {
    const today = c.mention(kind, true, around());
    assert.deepEqual([pools(today), today.offers, today.gesture], [[pool], [], "cheer"], kind);
  }
  assert.deepEqual(pools(c.calledOff(around())), ["day.off"]);
});

test("how it went is heard in whatever they say to that, and only once", () => {
  for (const [line, lang, how] of [
    ["it went really well, I think", "en", "good"], ["the exam didn't go well", "en", "bad"], ["so so", "en", "okay"], ["i passed!", "en", "good"], ["it was awful, really", "en", "bad"],
    ["çok iyi geçti valla", "tr", "good"], ["sınav hiç iyi geçmedi", "tr", "bad"], ["eh işte", "tr", "okay"], ["what is the weather", "en", null], ["on my way home", "en", null],
  ]) assert.equal(howWent(line, lang), how, line);
  const c = chat();
  c.wonders();
  assert.equal(c.takes("it went really well, I think", "en", [], 0, true), "mine", "whoever else is there");
  assert.deepEqual(say(c, "it went really well, I think"), ["went.good"]);
  c.wonders();
  assert.equal(c.takes("how do I center a div", "en", [], 0, true), null, "that is no answer");
  const kept = [];
  const d = new Chat({ said: [], met: "" }, (memory) => kept.push(memory), () => 0.5);
  d.wonders();
  const bad = d.answer("the exam didn't go well", around());
  assert.deepEqual([pools(bad), bad.gesture, kept], [["went.bad"], "soft", []]);
  // What they write on is read, and is nobody else's.
  assert.ok(d.isLow(NOON.getTime()));
  assert.deepEqual(say(d, "I had studied for weeks"), ["more"]);
});

test("nothing of who was sad is kept", () => {
  const kept = [];
  const c = new Chat({ said: [], met: "" }, (memory) => kept.push(memory), () => 0.5);
  c.answer("i'm sad", around());
  c.answer("it was a long year", around());
  c.answer("i want to die", around());
  assert.deepEqual(kept, []);
  c.answer("tell me a joke", around());
  assert.equal(kept.at(-1).said.length, 1);
  assert.ok(kept.at(-1).said.every(Number.isSafeInteger));
});

test("for somebody in danger there is one text, no character, and nobody is asked by itself", () => {
  const c = chat(0.5);
  const reply = c.answer("i don't want to live anymore", around({ asks: true, lines: lines({ owl: { sad: ["hoo"] } }) }));
  assert.deepEqual(reply.parts, ["one", "two", "three"]);
  assert.deepEqual([reply.crisis, reply.gesture, reply.offers], [true, "soft", [{ do: "helpline" }]]);
  assert.equal(c.takes("i don't want to live anymore", "en", [], 0, true), "mine");
  assert.deepEqual(say(c, "nobody would notice"), ["more"]);
});

test("a coin, a die, a hand and a number are fair, and known to be over", () => {
  const c = chat(0.1);
  const asked = c.answer("flip a coin", around());
  assert.deepEqual([pools(asked), asked.offers.map((offer) => offer.line)], [["coin.ask"], ["heads", "tails"]]);
  assert.deepEqual(c.answer("heads", around()).parts, ["[coin.won] a heads."]);
  const d = chat(0.1);
  say(d, "heads or tails");
  assert.deepEqual(d.answer("tails", around()).parts, ["[coin.lost] a heads."]);
  let heads = 0;
  for (let i = 0; i < 2_000; i++) {
    const e = new Chat();
    e.answer("flip a coin", around());
    heads += pools(e.answer("heads", around()))[0] === "coin.won" ? 1 : 0;
  }
  assert.ok(heads > 850 && heads < 1_150, `${heads} of 2000`);
  // Scissors cut paper.
  const f = chat(0.1, 0.5, 0.1);
  say(f, "rock paper scissors");
  assert.deepEqual(f.answer("scissors", around()).parts, ["[rps.won] a paper scissors."]);
  const g = chat(0.35);
  say(g, "guess the number");
  assert.equal(g.takes("7", "en", [], 0, true), "mine");
  assert.deepEqual([say(g, "7"), say(g, "2"), say(g, "4")], [["number.lower"], ["number.higher"], ["number.right"]]);
  assert.equal(g.takes("7", "en", [], 0, true), null, "the game is over");
  const h = chat(0.35);
  say(h, "guess the number");
  assert.deepEqual(say(h, "no"), ["game.over"]);
});

test("\"another one\" is another of the same, and nothing is said twice in a row", () => {
  const c = chat(0.5);
  const said = [c.answer("tell me a joke", around()), c.answer("another one", around()), c.answer("one more", around())].map((reply) => reply.parts[0]);
  assert.ok(said.every((line) => line.startsWith("[joke]")));
  assert.notEqual(said[0], said[1]);
  assert.notEqual(said[1], said[2]);
  // Over days, too: what was said last is the last to be said again.
  const jokes = Array.from({ length: 12 }, (_, i) => `joke ${i}.`);
  let memory = { said: [], met: "" };
  const heard = [];
  for (let i = 0; i < 12; i++) heard.push(new Chat(memory, (next) => { memory = next; }).answer("tell me a joke", around({ lines: lines({ all: { joke: jokes } }) })).parts[0]);
  for (let i = 1; i < 12; i++) assert.ok(!heard.slice(Math.max(0, i - 5), i).includes(heard[i]), `${heard[i]} came again after ${i}`);
});

test("it speaks of what is so, and of nothing else", () => {
  const c = chat(0.99);
  assert.deepEqual(say(c, "what did i miss"), ["fact.calm"]);
  const busy = around({}, { done: [{ name: "docs", failed: true }, { name: "shop", failed: false }], waits: { name: "api", ms: 240_000 }, waitsText: "4 min", works: ["ml"] });
  const reply = chat().answer("what did i miss", busy);
  assert.deepEqual(reply.parts.map((part) => part.replace(/ [ab]\b/, "")), ["[fact.waits] api 4 min.", "[fact.failed] docs.", "[fact.done] shop."].map((part) => part.replace("] ", "] ")));
  assert.deepEqual([reply.offers, reply.own], [[{ do: "show" }], true]);
  assert.deepEqual(say(chat(), "how long have we been working", around({}, { longMs: 9e6, longText: "2 h 30 min" })), ["fact.long"]);
  assert.deepEqual(say(chat(), "i'm tired", around({}, { longMs: 9e6, longText: "2 h 30 min" })), ["tired", "fact.long"]);
  assert.deepEqual(say(chat(), "what are you doing", around({ did: "preen" })), ["did.preen"]);
  assert.deepEqual(say(chat(), "what are you doing", around({ did: "something it has no word for" })), ["doing"]);
  // No slot is ever left open, and no line with one that nothing stands for is said.
  const all = ["hi", "back", "how are you", "what are you doing", "what happened", "how long has it been", "what did we do today", "do you know my name", "i'm tired", "what's up", "status", "are you there", "good night", "what day is it"];
  for (let i = 0; i < 3_000; i++) {
    const facts = { ...(i % 2 ? { song: "Night Watch" } : {}), ...(i % 3 ? {} : { works: ["a", "b"] }), ...(i % 5 ? {} : { timer: { text: i % 2 ? "tea" : "", left: "3:20" } }), ...(i % 7 ? {} : { next: { what: "Dentist", when: "15:00" } }), ...(i % 4 ? {} : { sky: ["rain", "snow", "hot", "cold", "clear"][i % 5], degrees: "33°" }), hats: i % 3, ...(i % 11 ? {} : { decided: { allowed: 3, denied: 0 } }) };
    const one = new Chat();
    for (const part of one.answer(all[i % all.length], around({ name: i % 2 ? "Ada" : "" }, facts)).parts) assert.doesNotMatch(part, /[{}]|undefined|null|NaN/, part);
  }
});

test("a name that is known is said when it is asked for", () => {
  assert.match(chat().answer("do you know my name", around({ name: "Ada" })).parts[0], /Ada/);
  assert.equal(chat().answer("do you know my name", around()).parts[0], "[knowname] c.");
});

test("a morning's hello brings the day, once", () => {
  const morning = around({ at: new Date(2026, 11, 26, 9, 0) }, { hasDay: true });
  const c = new Chat({ said: [], met: "" }, () => {}, () => 0.99);
  assert.equal(c.answer("good morning", morning).does, "day");
  assert.equal(c.answer("good morning", morning).does, undefined);
  assert.equal(new Chat({ said: [], met: "" }, () => {}, () => 0.99).answer("good morning", around({ at: morning.at })).does, undefined, "an empty day is not shown");
});

test("what it doesn't know it has heard, and says what can be done with it", () => {
  const reply = chat().answer("what a strange day this is", around());
  assert.deepEqual([pools(reply), reply.offers.map((offer) => offer.do)], [["listen"], ["note", "search", "who"]]);
});

test("a character is heard most, its family often, and everybody's lines now and then", () => {
  const mine = lines({ owl: { hi: ["owl 1", "owl 2", "owl 3"] }, dry: { hi: ["dry 1", "dry 2", "dry 3"] } });
  const heard = { owl: 0, dry: 0, all: 0 };
  let memory = { said: [], met: "x" };
  for (let i = 0; i < 900; i++) {
    const c = new Chat({ said: [], met: "2026-11-26" });
    const [line] = c.answer("hi", around({ lines: mine })).parts;
    heard[line.startsWith("owl") ? "owl" : line.startsWith("dry") ? "dry" : "all"]++;
  }
  assert.ok(heard.owl > heard.dry && heard.dry > heard.all && heard.all > 30, JSON.stringify(heard));
  assert.ok(memory);
});

test("what the island's page says is read as names and numbers", () => {
  assert.deepEqual(readFacts("nonsense"), NO_FACTS);
  const read = readFacts(JSON.stringify({ works: ["a\u0007b", 7, "{name}"], done: [{ name: "x", failed: "yes" }, {}], waits: { name: "w", ms: -4 }, longMs: "9", decided: { allowed: 2.7, denied: 1 } }));
  assert.deepEqual(read, { works: ["a b", "name"], done: [{ name: "x", failed: false }], waits: { name: "w", ms: 0 }, longMs: 0, decided: { allowed: 2, denied: 1 } });
});

test("beside something else only what matters is told", () => {
  const facts = { ...FACTS, works: ["a"], song: "Night Watch", hats: 2 };
  assert.deepEqual(factsWorth(facts, { did: null, felt: null }, "aside"), ["fact.song", "fact.hat"]);
  assert.deepEqual(factsWorth(facts, { did: null, felt: null }, "news"), ["fact.works"]);
});

test("a line's number is the same every day", () => {
  assert.equal(mark("I know. You may continue."), mark("I know. You may continue."));
  assert.notEqual(mark("a"), mark("b"));
});
