// The session's page in its parts: signs for the letters steps begin with, what was left running, the gauges, and what a
// plan's limit means (src/ui/session-steps.ts, src/ui/left-list.ts, src/ui/gauges.ts, src/core/plan-stop.ts).

import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { fire } = await import("./fake-dom.mjs");
const { backTasks, hasPage, leftOf, lookAt } = await import("../src/core/left.ts");
const { isGoingOn, planStop, saysLimit, stopSays } = await import("../src/core/plan-stop.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { gauges } = await import("../src/ui/gauges.ts");
const { buildLeftList } = await import("../src/ui/left-list.ts");
const { stopText } = await import("../src/ui/limit-text.ts");
const { signOf, stepList } = await import("../src/ui/session-steps.ts");

await setLang("en");
const all = (el, cls) => el.byClass(cls);
const texts = (el, cls) => all(el, cls).map((one) => one.textContent);
const press = (el) => fire(el, "click");

test("a step's letter becomes a sign, and its words stay", () => {
  const of = (text, kind) => { const { sign, text: words } = signOf({ text, kind }); return [sign, words]; };
  assert.deepEqual(of("✎ main.ts +2 −1"), ["write", "main.ts +2 −1"]);
  assert.deepEqual(of("» fix it"), ["said", "fix it"]);
  assert.deepEqual(of("+ subagent started"), ["helper", "subagent started"]);
  assert.deepEqual(of("Running · npm test", "run"), ["run", "Running · npm test"]);
  assert.deepEqual(of("Session started"), [null, "Session started"]);
  assert.deepEqual(of("»"), [null, "»"], "a letter alone is a text");
  assert.deepEqual(of("constructor of a class"), [null, "constructor of a class"]);
});

test("every letter a step of Nobi's own begins with has a sign", () => {
  const source = readFileSync(new URL("../src/i18n/island.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/island/hooks.ts", import.meta.url), "utf8");
  const letters = new Set([...source.matchAll(/"step\.[\w.]+": "([^\p{L}\d{" ]) /gu), ...source.matchAll(/State\.step\(s, (?:why \? )?`([^\p{L}\d$` ]) /gu)].map((m) => m[1]));
  assert.ok(letters.size > 8, [...letters].join(" "));
  assert.deepEqual([...letters].filter((letter) => !signOf({ text: `${letter} x` }).sign), []);
});

test("the thread: the newest first, a time where the minute changes, lines in their colours", () => {
  const at = new Date(2026, 11, 25, 9, 41, 30).getTime();
  const steps = [
    { t: at - 60_000, text: "» go" }, { t: at, text: "Reading · a.ts", kind: "read" }, { t: at + 1, text: "✎ a.ts +2 −0" },
    { t: at + 2, text: "rm -rf /", level: "critical", title: "rm -rf / --no-preserve-root" },
  ];
  const list = stepList(steps, true);
  assert.deepEqual(texts(list, "step-time"), ["09:41", "", "", "09:40"]);
  assert.deepEqual(texts(list, "step-text"), ["rm -rf /", "a.ts+2", "Reading · a.ts", "go"]);
  assert.deepEqual(texts(list, "change-add"), ["+2"]);
  assert.equal(all(list, "change-del").length, 0, "none went");
  const [first] = list.children;
  assert.deepEqual([first.className, first.getAttribute("title")], ["lvl-critical", "rm -rf / --no-preserve-root"]);
  assert.match(list.className, /is-lit/);
  // What ends in a count without being an edit is left as it is.
  assert.deepEqual(texts(stepList([{ t: at, text: "Changes thrown away: a.ts +2 (3 files)" }], false), "step-text"), ["Changes thrown away: a.ts +2 (3 files)"]);
});

test("what Claude Code has in the back is told apart from its helpers", () => {
  const told = [
    { id: "b1", type: "shell", status: "running", command: "npm run dev", description: "Start it" },
    { id: "a1", type: "subagent", status: "running", description: "look" },
    { id: "b2", type: "shell", status: "completed", command: "make" },
    { id: "r1", type: "remote_agent", status: "running", description: "An agent in the cloud" },
    null, "x",
  ];
  const { helpers, tasks } = backTasks(told);
  assert.deepEqual([helpers, tasks.map((task) => task.id)], [1, ["b1", "r1"]]);
  assert.deepEqual(backTasks(undefined), { helpers: 0, tasks: null });
  assert.deepEqual(backTasks([{ type: 7 }]).tasks, [{ id: "", command: "", what: "" }]);
  const s = { id: "s", tasks, left: null, over: true };
  assert.deepEqual(leftOf(s).map((left) => left.command), ["npm run dev", "An agent in the cloud"]);
  // Only a command can be looked for, and what isn't one stays on its agent's word.
  assert.deepEqual(lookAt(s), { session: "s", tasks: [{ id: "b1", command: "npm run dev" }], over: true });
  assert.deepEqual(leftOf({ ...s, left: [] }).map((left) => left.command), ["An agent in the cloud"]);
  assert.equal(lookAt({ ...s, tasks: null }).tasks, null, "an agent that doesn't say");
});

test("what goes on has a way to its page, and ends on the second press", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const did = [];
  let ended;
  const list = buildLeftList(
    { openPort: (id, left, port) => did.push([id, left.id, port]), stopLeft: (id, left) => { did.push([id, left.task]); return new Promise((resolve) => { ended = resolve; }); } },
    (ms) => `${Math.round(ms / 60_000)} min`,
  );
  const server = { id: 4, task: "b1", command: "npm run dev", ports: [5173, 5432, 9000], since: Date.now() - 12 * 60_000, stop: true };
  list.sync("s", [server, { ...server, id: 5, task: "", command: "tail -f x", ports: [], since: 0, stop: false }]);
  assert.equal(list.el.hidden, false);
  assert.deepEqual([texts(list.el, "left-what"), texts(list.el, "left-age")], [["npm run dev", "tail -f x"], ["12 min", ""]]);
  const [page, database] = all(list.el, "left-port");
  assert.deepEqual([page.tagName, page.textContent, database.tagName, database.textContent, texts(list.el, "left-more")], ["BUTTON", "localhost:5173", "SPAN", ":5432", ["+1"]]);
  press(page);
  assert.deepEqual(did.splice(0), [["s", 4, 5173]]);
  const [stop, none] = all(list.el, "left-stop");
  assert.deepEqual([stop.textContent, stop.getAttribute("aria-label"), none.hidden], ["Stop", "Stop npm run dev", true]);
  press(stop);
  assert.deepEqual([stop.textContent, did.length], ["Stop it?", 0]);
  // Another look in between leaves the question, and the row, where they are.
  list.sync("s", [{ ...server, ports: [5173] }]);
  assert.equal(all(list.el, "left-stop")[0], stop);
  assert.deepEqual([stop.textContent, texts(list.el, "left-port")], ["Stop it?", ["localhost:5173"]]);
  press(stop);
  assert.deepEqual([did.splice(0), stop.textContent, stop.disabled], [[["s", "b1"]], "Stopping…", true]);
  ended();
  await Promise.resolve().then(() => {}).then(() => {});
  assert.deepEqual([stop.textContent, stop.disabled], ["Stop", false], "it goes on");
  list.sync("s", []);
  assert.equal(list.el.hidden, true);
  assert.ok(hasPage(3000) && !hasPage(5432));
  mock.timers.reset();
});

test("the gauges: absent when nobody knows, and Compact from 60 % on, saying which way", () => {
  const now = Date.now();
  const usage = (context) => ({ model: "Opus 5.6", context, costUsd: 1.42, at: now });
  const plan = { fiveHour: { used: 91, resetsAt: now + 60_000, at: now }, sevenDay: { used: 23, resetsAt: now - 1, at: now }, at: now };
  let pressed = 0;
  const of = (u, limits, way) => gauges(u, limits, way, () => pressed++, now);
  assert.equal(of(null, null, "asks"), null);
  assert.equal(of({ ...usage(null), costUsd: null }, null, "asks"), null);
  const calm = of(usage(38), plan, "asks");
  assert.deepEqual([texts(calm, "gauge-pct"), texts(calm, "gauge-cost"), all(calm, "gauge-compact").length], [["38%", "91%"], ["$1.42"], 0]);
  assert.match(all(calm, "gauge-plan")[0].className, /hot/);
  assert.equal(all(of(usage(null), plan, "asks"), "gauge-context").length, 0, "after a compaction");
  for (const [context, way, says] of [[59, "asks", null], [60, "asks", "Compact"], [78, "types", "Compact"], [78, "copies", "Copy /compact"], [78, null, null]]) {
    const [button] = all(of(usage(context), null, way), "gauge-compact");
    assert.equal(button?.textContent ?? null, says, `${context} ${way}`);
    if (button) press(button);
  }
  assert.equal(pressed, 3);
});

test("a plan's limit: until when, and who goes on", () => {
  const now = new Date(2026, 11, 25, 9, 0).getTime();
  const at = now + 42 * 60_000;
  const stop = (told, plan = null) => planStop(told, plan, now);
  assert.deepEqual(stop({ resets_at: at / 1000, goes_on: true }), { at, goesOn: true, wantsEnter: false });
  assert.deepEqual(stop({ resets_at: 7, goes_on: true }).at, null, "that is no time");
  const spent = { used: 100, resetsAt: at, at: now };
  assert.equal(stop(undefined, { fiveHour: spent, sevenDay: { ...spent, used: 40, resetsAt: at + 9 }, at: now }).at, at, "the window that is used up");
  assert.equal(stop(undefined, { fiveHour: spent, sevenDay: { ...spent, resetsAt: at + 9 }, at: now }).at, at + 9, "the later of both");
  const goes = { at, goesOn: true, wantsEnter: false };
  // It begins some time after the reset, and nobody says when its user has told it not to.
  assert.deepEqual([now, at, at + 5 * 60_000, at + 7 * 60_000].map((when) => stopSays(goes, when)), ["goesOn", "goesOn", "goesOn", "over"]);
  assert.deepEqual([now, at + 1].map((when) => stopSays({ ...goes, goesOn: false }, when)), ["resets", "over"]);
  assert.deepEqual([stopText(goes, now), stopText({ ...goes, goesOn: false }, now)], ["Goes on by itself at 09:42", "Resets at 09:42"]);
  assert.equal(stopText({ ...goes, at: null }, now), "Goes on by itself once it resets");
  assert.equal(stopText({ at: null, goesOn: false, wantsEnter: false }, now), "");
  assert.match(stopText({ ...goes, wantsEnter: true }, now), /Press Enter there/);
  assert.ok(isGoingOn("Your claude.ai usage limit has reset. Continue the task") && !isGoingOn("go on: Your claude.ai usage limit has reset"));
  assert.ok(saysLimit("You've hit your usage limit. Try again at 3:05 PM.") && !saysLimit("stream error") && !saysLimit(null));
});
