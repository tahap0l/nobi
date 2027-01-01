// A session whose turn ended with a question to its user (src/core/attention.ts `asksYou`): what its news, its row, its page,
// the pill, the mascot and the phone say of it, and until when.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-window.mjs");
const { fire } = await import("./fake-dom.mjs");
const { asksYou, needsUser, rests } = await import("../src/core/attention.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { Sound } = await import("../src/core/sound.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { factsFor, waiting } = await import("../src/island/nudges.ts");
const { phoneLine } = await import("../src/island/phone-line.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { buildViews } = await import("../src/ui/views.ts");

await setLang("en");
const QUESTION = "Shall I also update the tests?";
const ANSWER = `I've fixed the parser.\n\n${QUESTION}`;
const news = [];
Bridge.notify = async (kind, title, body) => void news.push(["toast", kind, title, body]);
Bridge.chatThought = async (what) => void news.push(["thought", what]);
Bridge.log = async () => {};
Sound.play = (cue) => void news.push(["sound", cue]);
const island = {
  flash: (text, tone) => void news.push(["flash", text, tone]),
  react: (how) => void news.push(["react", how]),
  showSession: (id) => { State.session(id).fresh = false; },
  showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showRecap: async () => {}, showNews: () => false,
};
const send = (event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: "s1", cwd: "/w/app", nobi_parents: [{ pid: 7, name: "zsh" }], ...extra });
const s1 = () => State.session("s1");
/** A turn of so many minutes that ends with these words. */
const turn = (text, { minutes = 1, ...extra } = {}) => {
  send("UserPromptSubmit", { prompt: "fix the parser", ...extra });
  State.session(extra.session_id ?? "s1").turn.at -= minutes * 60_000;
  news.length = 0;
  send("Stop", { nobi_answer: { text, cut: false }, ...extra });
};

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
  State.paused = false;
  State.mode = "compact";
  State.view = "overview";
  State.detailId = null;
  State.settings.expandOnFinish = false;
  news.length = 0;
});

test("what ends with a question isn't done: its news says that it asks, and what", () => {
  turn(ANSWER, { minutes: 30 });
  assert.deepEqual([s1().state, s1().over, s1().fresh, asksYou(s1()), needsUser(s1())], ["question", true, true, QUESTION, true]);
  assert.deepEqual(news, [
    ["react", "hoot"], ["sound", "hoot"], ["toast", "waiting", "app has a question for you", QUESTION], ["flash", "app has a question for you", "warn"],
  ], "and no word about a long run that is over");
  assert.equal(State.mood, "question");
});

test("a polite ending is no question: what is done stays done", () => {
  turn("I've fixed the parser. Anything else?", { minutes: 30 });
  assert.deepEqual([s1().state, asksYou(s1()), needsUser(s1()), State.mood], ["finished", null, false, "finished"]);
  assert.deepEqual(news.map(([what, how]) => [what, how]), [["thought", "done"], ["react", "happy"], ["sound", "finish"], ["toast", "finished"], ["flash", "✓ app finished"]]);
});

test("once it has been read it goes on asking, and calls nobody any more", () => {
  turn(ANSWER);
  assert.equal(waiting().length, 1);
  s1().fresh = false;
  s1().stateSince -= 60_000;
  assert.deepEqual([asksYou(s1()), needsUser(s1()), rests(s1()), waiting().length], [QUESTION, false, true, 0]);
  assert.notEqual(State.mood, "question");
  news.length = 0;
  send("Notification", { notification_type: "idle_prompt", message: "Claude is waiting for your input" });
  assert.deepEqual([news, s1().state], [[], "question"]);
});

test("reminded before anybody has read it, the question is said again", () => {
  turn(ANSWER);
  s1().stateSince -= 60_000;
  news.length = 0;
  send("Notification", { notification_type: "idle_prompt", message: "Claude is waiting for your input" });
  assert.deepEqual(news.find(([what]) => what === "toast"), ["toast", "waiting", "app is waiting for you", QUESTION]);
  assert.equal(asksYou(s1()), QUESTION);
});

test("what trails in after the turn doesn't answer it, and a prompt does", () => {
  turn(ANSWER);
  send("PostToolUse", { tool_name: "Bash", tool_input: { command: "ls" } });
  assert.equal(asksYou(s1()), QUESTION);
  send("UserPromptSubmit", { prompt: "yes" });
  assert.deepEqual([s1().state, asksYou(s1())], ["thinking", null]);
});

test("while Nobi is paused it is kept all the same, and told to nobody", () => {
  send("UserPromptSubmit", { prompt: "fix the parser" });
  State.paused = true;
  news.length = 0;
  send("Stop", { nobi_answer: { text: ANSWER, cut: false } });
  assert.deepEqual([asksYou(s1()), news, State.mood], [QUESTION, [], "sleeping"]);
});

test("a page that came up by itself has been read by nobody", () => {
  State.settings.expandOnFinish = true;
  turn(ANSWER);
  assert.equal(s1().fresh, true);
  turn("I've fixed the parser.");
  assert.equal(s1().fresh, false, "what is done is seen with that, as ever");
});

test("the pill says whose question it is and has the agent's words", () => {
  const says = () => pillSays(Date.now(), () => "Wed, Dec 23");
  turn(ANSWER);
  const { text, tone, who, whole } = says();
  assert.deepEqual([text, tone, who, whole], [`app: ${QUESTION}`, "warn", s1(), false]);
  turn(ANSWER, { session_id: "s2", cwd: "/w/two" });
  assert.equal(says().text, "2 need you");
  for (const s of State.sessions) s.fresh = false;
  assert.equal(says().text, "Wed, Dec 23");
});

test("whoever comes back hears that it asks, before what is done", () => {
  turn("Done.", { session_id: "s2", cwd: "/w/two" });
  turn(ANSWER);
  assert.deepEqual(factsFor("back", 0).rows.map(({ text, is }) => [text, is]), [["app", "Has a question"], ["two", "Done"]]);
});

test("the phone hears that it asks, and not what", () => {
  turn(ANSWER);
  assert.equal(phoneLine(s1()), "? app: Has a question · Not tested");
});

/** The island's views with what they ask for written down. */
function views() {
  const asked = [];
  const actions = new Proxy({}, { get: (_, name) => (...args) => (asked.push([name, ...args]), name === "tell" ? Promise.resolve(true) : undefined) });
  return { asked, view: (name) => buildViews(actions).views.get(name) };
}
const shown = (el, cls) => el.byClass(cls).filter((one) => !one.hidden);

test("its row has the question and the box to answer it in", async () => {
  turn(ANSWER);
  const { asked, view } = views();
  const list = view("overview");
  list.sync();
  assert.deepEqual(shown(list.el, "session-state").map((one) => one.textContent), ["Has a question"]);
  assert.deepEqual(shown(list.el, "session-text").map((one) => one.textContent), [QUESTION]);
  const [form] = shown(list.el, "row-answer");
  const [box] = form.byClass("tell-box");
  assert.deepEqual(shown(list.el, "row-act"), [], "the way to its window is no longer the one thing to press");
  box.value = "yes, please";
  fire(box, "input");
  assert.equal(s1().draft, "yes, please", "the same words stand on its page");
  fire(form, "submit");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(asked.filter(([name]) => name === "tell"), [["tell", "s1", "yes, please"]]);
  assert.deepEqual([box.value, s1().draft], ["", ""]);
  s1().fresh = false;
  list.sync();
  assert.deepEqual(shown(list.el, "row-answer"), [], "read, it takes less room");
  assert.deepEqual(shown(list.el, "session-state").map((one) => one.textContent), ["Has a question"]);
});

test("where nobody can write to its agent there is no box", () => {
  turn(ANSWER, { nobi_parents: [] });
  const list = views().view("overview");
  list.sync();
  assert.deepEqual([shown(list.el, "row-answer").length, shown(list.el, "session-text")[0].textContent], [0, QUESTION]);
});

test("its page begins with the question, and the box stands right under it", () => {
  turn(ANSWER);
  State.detailId = "s1";
  const page = views().view("session");
  page.sync();
  assert.deepEqual(shown(page.el, "asks-what").map((one) => one.textContent), [QUESTION]);
  assert.ok(page.el.classList.contains("asked"));
  assert.equal(shown(page.el, "detail-tell").length, 1);
  send("UserPromptSubmit", { prompt: "yes" });
  page.sync();
  assert.deepEqual([shown(page.el, "detail-asks").length, page.el.classList.contains("asked")], [0, false]);
});
