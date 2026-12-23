// A talk with the mascot, as far as it is words (src/core/live.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { Ending, ENDS, Loudness, SILENCE_MS, endOf, farewell, hear, isFault, lastWish, outcome, pieces, prompt, put, turnsOf } = await import("../src/core/live.ts");
const { FAREWELLS } = await import("../src/core/live-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");
const { k } = await import("../src/i18n/talk.ts");

const said = (message) => hear(JSON.stringify(message));

test("both dialects of the voice model are understood", () => {
  // With a key.
  assert.deepEqual(said({ type: "session.started", session: { id: "s" } }), { is: "began" });
  assert.deepEqual(said({ type: "session.input_transcript.delta", event_id: "e", delta: "Set a", start_ms: 1200, end_ms: 1500 }), { is: "said", by: "user", text: "Set a", from: 1200, to: 1500 });
  assert.deepEqual(said({ type: "session.output_transcript.delta", delta: " Sure", start_ms: 0, end_ms: 90 }), { is: "said", by: "mascot", text: " Sure", from: 0, to: 90 });
  assert.deepEqual(said({ type: "session.delegation.created", offset_ms: 9, delegation: { id: "d1", type: "delegation", target: "client" } }), { is: "wish", id: "d1", text: "" });
  assert.deepEqual(said({ type: "session.closed", reason: "expired", usage: { seconds: 3 } }), { is: "over", why: "ended:expired" });
  // Through Codex.
  assert.deepEqual(said({ type: "input_transcript.added", item: { text: "Merhaba" } }), { is: "said", by: "user", text: "Merhaba", from: null, to: null });
  assert.deepEqual(said({ type: "delegation.created", item: { id: "d2", type: "delegation", content: [{ type: "input_text", text: "what time" }, { type: "input_text", text: "is it" }] } }), { is: "wish", id: "d2", text: "what time is it" });
  assert.deepEqual(said({ type: "delegation.created", item: { id: "d3", content: [] } }), { is: "wish", id: "d3", text: "" });
});

test("of an error only OpenAI's word for it is kept", () => {
  assert.deepEqual(said({ type: "error", error: { type: "invalid_request_error", code: "invalid_value", message: "You said: my secret" } }), { is: "fault", code: "invalid_value" });
  assert.deepEqual(said({ type: "error", error: { type: "server_error", code: null } }), { is: "fault", code: "server_error" });
  assert.deepEqual(said({ type: "error", error: { code: "a sentence with what was said" } }), { is: "fault", code: "unsaid" });
});

test("what isn't for us, or no message at all, is passed over", () => {
  for (const other of ["", "not json", "null", "3", "[]", '{"type":3}', '{"type":"session.usage.updated"}', '{"type":"turn.done"}', '{"type":"session.input_transcript.delta"}', '{"type":"delegation.created"}']) {
    assert.equal(hear(other), null, other);
  }
  assert.equal(hear(new ArrayBuffer(4)), null);
});

test("an answer goes out in the dialect of the way, in pieces that fit", () => {
  const [one, ...more] = outcome("key", "d1", "The  timer\nis set.").map((m) => JSON.parse(m));
  assert.deepEqual([one.type, one.delegation_id, one.content, more.length], ["session.commentary.append", "d1", "The timer is set.", 0]);
  const long = "Yarın sabah dokuzda dişçi, on birde toplantı var. ".repeat(20);
  const all = outcome("codex", "d2", long).map((m) => JSON.parse(m));
  assert.ok(all.length > 2);
  for (const m of all) {
    assert.deepEqual([m.type, m.delegation_item_id, m.channel], ["delegation.context.append", "d2", "speakable"]);
    assert.ok(Buffer.byteLength(m.content[0].text) <= 500);
  }
  assert.equal(all.map((m) => m.content[0].text).join(""), long.trim());
  assert.deepEqual(outcome("key", "d3", " "), []);
});

test("a text is cut between words, and never within a letter", () => {
  assert.deepEqual(pieces("one two three four", 9), ["one two ", "three ", "four"]);
  assert.deepEqual(pieces("ğğğğğ", 4), ["ğğ", "ğğ", "ğ"]);
  assert.deepEqual(pieces("👋🏽👋", 5), ["👋", "🏽", "👋"]);
  assert.deepEqual(pieces("", 9), []);
});

test("words come together to lines, in the order they were spoken", () => {
  const lines = [];
  put(lines, "user", "What's", 0, 300);
  put(lines, "user", " on today?", 300, 900);
  // The mascot has begun to answer before the end of the question was written down.
  put(lines, "mascot", "Let me see.", 1400, 2000);
  put(lines, "user", " And tomorrow?", 1000, 1300);
  put(lines, "mascot", "Two things.", 2100, 2600);
  assert.deepEqual(lines.map((l) => [l.by, l.text]), [["user", "What's on today? And tomorrow?"], ["mascot", "Let me see. Two things."]]);
  // A "yes" in between doesn't end the mascot's line; a pause does.
  put(lines, "user", "yes", 4500, 4600);
  put(lines, "mascot", " First the dentist", 2700, 4700);
  put(lines, "mascot", "Then lunch.", 9000, 9500);
  assert.deepEqual(lines.map((l) => l.text), ["What's on today? And tomorrow?", "Let me see. Two things. First the dentist", "yes", "Then lunch."]);
});

test("words that arrive late stand before what answers them", () => {
  const lines = [];
  put(lines, "mascot", "Eight o'clock.", 2000, 2600);
  put(lines, "user", "What time is it?", 500, 1200);
  assert.deepEqual(lines.map((l) => l.by), ["user", "mascot"]);
});

test("a line that is told anew each time isn't doubled", () => {
  const lines = [];
  put(lines, "user", "Set", 100, 200);
  put(lines, "user", "Set a timer", 100, 600);
  assert.equal(lines[0].text, "Set a timer");
});

test("a wish without words is about what was said last", () => {
  const line = (by, text, from) => ({ by, text, from, to: from + 100 });
  const wish = (lines, since = 0) => lastWish(lines, new Map(), since);
  const lines = [line("user", "Hello.", 0), line("mascot", "Hi!", 1_000), line("user", "A timer,", 2_000), line("user", "five minutes.", 4_000)];
  assert.equal(wish([]), "");
  assert.equal(wish(lines), "A timer, five minutes.");
  assert.equal(wish([...lines, line("mascot", "Let me see…", 5_000)]), "A timer, five minutes.");
  assert.equal(wish(lines, 9_000), "", "the words for it never came");
});

test("what was taken for a wish isn't taken for another", () => {
  const taken = new Map();
  const said = { by: "user", text: "Set a timer.", from: 0, to: 900 };
  assert.equal(lastWish([said], taken, 0), "Set a timer.");
  assert.equal(lastWish([said], taken, 0), "");
  said.text += " And note: milk.";
  assert.equal(lastWish([said], taken, 0), "And note: milk.");
});

test("a goodbye is one in every language, with thanks and all", () => {
  for (const [line, first] of [
    ["Bye!", false], ["Okay, thank you very much, bye bye.", false], ["Good night, Nobi.", true], ["That's all, thanks.", false],
    ["Tamam, teşekkürler, görüşürüz Nobi!", false], ["İYİ GECELER", true], ["Hadi hoşça kal.", false], ["İyi akşamlar.", false],
    ["Alles klar, danke, tschüss!", false], ["Vale, gracias. ¡Hasta luego!", false], ["Merci, à bientôt !", false], ["Oke, terima kasih, sampai jumpa.", false],
    ["Va bene, grazie, ciao ciao!", false], ["ありがとう、じゃあね。", false], ["네, 감사합니다. 안녕히 계세요.", false], ["Oké, bedankt, doei!", false],
    ["Dobra, dzięki, na razie!", false], ["Tá bom, obrigado, tchau!", false], ["Ну всё, спасибо, пока!", false], ["Дякую, до побачення!", false],
    ["Cảm ơn nhé, tạm biệt!", false], ["好的，谢谢，再见。", false], ["好，謝謝你，掰掰！", false],
  ]) {
    assert.equal(farewell(line, first), "sure", line);
  }
});

test("a goodbye that is about something else is none, or has to be answered by one", () => {
  for (const line of [
    "", "Set a timer for five minutes.", "How do you say goodbye?", "Tell her that I say bye when she calls.", "Müziği kapat.", "Bugün ne var?",
    "Görüşürüz diye bir şarkı vardı, onu çal.", "The bypass is closed.", "Bis morgen muss das fertig sein.", "Пока не знаю точно, может быть потом решим.",
  ]) {
    assert.notEqual(farewell(line, false), "sure", line);
  }
  assert.equal(farewell("How do you say goodbye?", false), "");
  assert.equal(farewell("I have to go and cook now, bye", false), "maybe");
  assert.equal(farewell("Ben şimdi yemek yapacağım, görüşürüz.", false), "maybe");
  // Said first, it is a greeting.
  assert.equal(farewell("İyi akşamlar!", true), "");
  assert.equal(farewell("Ciao Nobi", true), "");
});

test("every language has its goodbyes, each of them once", () => {
  for (const lang of Object.keys(LANGS)) {
    const { bye, greets, with: around } = FAREWELLS[lang];
    const all = [bye, greets, around].flatMap((list) => list.split("|").filter(Boolean));
    assert.ok(bye.split("|").length >= 8, lang);
    assert.equal(new Set(all).size, all.length, `${lang}: ${all.filter((p, i) => all.indexOf(p) !== i)}`);
    for (const phrase of all) assert.equal(phrase, phrase.toLocaleLowerCase(lang).trim(), `${lang}: ${phrase}`);
    for (const phrase of bye.split("|")) assert.equal(farewell(phrase, true), "sure", `${lang}: ${phrase}`);
  }
});

test("a talk ends after a goodbye that was answered, or a minute of silence", () => {
  const line = (by, text) => ({ by, text, from: 0, to: 0 });
  const ending = new Ending(0);
  ending.said(line("user", "Hi"), 1_000);
  assert.equal(ending.over(SILENCE_MS), null);
  assert.equal(ending.over(SILENCE_MS + 1_000), "silence");
  ending.stirs(50_000);
  assert.equal(ending.over(SILENCE_MS + 1_000), null, "somebody is heard, or something is being done");
  ending.said(line("mascot", "Hello!"), 51_000);
  ending.said(line("user", "Okay, bye!"), 60_000);
  assert.equal(ending.over(60_500), null, "it may still want to say something");
  ending.said(line("mascot", "Bye!"), 61_000);
  assert.equal(ending.over(62_000), null);
  assert.equal(ending.over(62_800), "bye");
  ending.said(line("user", "Wait, one more thing"), 62_900);
  assert.equal(ending.over(70_000), null, "it was taken back");
  // Only the mascot can tell whether this was one.
  ending.said(line("user", "I have to go and cook now, bye"), 80_000);
  assert.equal(ending.over(85_000), null);
  ending.said(line("mascot", "Enjoy your meal, see you"), 86_000);
  assert.equal(ending.over(88_000), "bye");
});

test("why a talk ended, for the user", () => {
  for (const quiet of ["user", "bye", "closed", "again", "over", "gone"]) assert.equal(endOf(quiet, "codex"), "");
  assert.equal(endOf("refused:401", "codex"), "signIn");
  assert.equal(endOf("refused:401:invalid_api_key", "key"), "key");
  assert.equal(endOf("refused:404", "codex"), "plan");
  assert.equal(endOf("refused:403:unsupported_country_region_territory", "codex"), "openai");
  assert.equal(endOf("refused:404:model_not_found", "key"), "model");
  assert.equal(endOf("refused:429:usage_limit_reached", "codex"), "limit");
  assert.equal(endOf("refused:429:insufficient_quota", "key"), "credit");
  assert.equal(endOf("refused:503", "codex"), "openai");
  assert.equal(endOf("ended:expired", "key"), "openai");
  assert.equal(endOf("cut:codex", "codex"), "cut");
  assert.equal(endOf("nobody", null), "nobody");
  assert.equal(endOf("what is this", null), "broken");
  assert.ok(isFault("cut") && !isFault("silence"));
});

test("why the microphone can't be had", async () => {
  const { whyNot } = await import("../src/talk/live-line.ts");
  for (const [name, why] of [["NotAllowedError", "mic-denied"], ["NotFoundError", "mic-none"], ["NotReadableError", "mic-busy"], ["", "mic-busy"]]) {
    assert.equal(whyNot(name), why);
    assert.notEqual(endOf(why, "key"), "broken");
  }
});

test("there is a sentence for every end", () => {
  for (const end of ENDS) assert.notEqual(k(`k.live.why.${end}`), `k.live.why.${end}`, end);
});

test("the voice is told who it is, which language to speak and what it can't do", () => {
  const told = prompt("wolf", "tr", new Date(2026, 11, 23, 21, 5));
  for (const part of ["You are Nobi", "a wolf: loyal", "Turkish (Türkçe)", "Wednesday", "23 December 2026", "21:05", "# Backchannel policy", "# Interruption policy", "# Delegation policy", "“volume 40”", "coding agent"]) {
    assert.ok(told.includes(part), part);
  }
  assert.doesNotMatch(told, /wrote just before/);
  // Far below what the model takes.
  for (const lang of Object.keys(LANGS)) assert.ok(prompt("owl", lang, new Date()).length < 7_000, lang);
});

test("what the two wrote before goes along, but nothing that was about the user's own things", () => {
  const before = [{ asked: "Capital of Peru?", answer: "Lima." }, { asked: "What does this letter want?", answer: "Money.", own: true, strange: true }];
  const told = prompt("owl", "en", new Date(), before);
  assert.match(told, /# What you two wrote just before\nUser: Capital of Peru\?\nYou: Lima\.$/);
  assert.ok(prompt("owl", "en", new Date(), Array(99).fill({ asked: "x".repeat(200), answer: "y".repeat(200) })).length < 12_000);
});

test("a talk becomes questions and answers", () => {
  const line = (by, text) => ({ by, text, from: 0, to: 0 });
  assert.deepEqual(turnsOf([line("mascot", "Hello."), line("user", "What's on"), line("user", "tomorrow?"), line("mascot", "Let me  see."), line("mascot", "The dentist."), line("user", "Thanks.")]), [
    { asked: "What's on tomorrow?", answer: "Let me see. The dentist." }, { asked: "Thanks.", answer: "" },
  ]);
});

test("the mascot is told how loud it is only when one could see the difference", () => {
  const loud = new Loudness();
  assert.equal(loud.news({ user: 0, mascot: 0.02 }), null, "quiet");
  assert.deepEqual(loud.news({ user: 0, mascot: 0.5 }), [0, 0.5]);
  assert.equal(loud.news({ user: 0.01, mascot: 0.51 }), null);
  assert.deepEqual(loud.news({ user: 0.99, mascot: 0 }), [1, 0]);
  assert.deepEqual(loud.news({ user: 0, mascot: 0 }), [0, 0], "and that it is quiet again");
});
