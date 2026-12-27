import assert from "node:assert/strict";
import { mock, test } from "node:test";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { IslandBridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
await setLang("en");
const { boundsBegin, boundsCrossed, whenLate } = await import("../src/island/bounds.ts");
const { buildTaskBounds } = await import("../src/ui/task-bounds.ts");
const { boundsCount, isBound, namesIn, nextMinutes, NO_BOUNDS } = await import("../src/core/bounds.ts");

test("a line of names is taken apart at commas and semicolons, each name once", () => {
  assert.deepEqual(namesIn(" src/login, tests/login ;src/login\n.env* "), ["src/login", "tests/login", ".env*"]);
  assert.deepEqual(namesIn(" , ;"), []);
  assert.equal([0, 15, 30, 60, 120, 0].every((now, i, all) => i === all.length - 1 || nextMinutes(now) === all[i + 1]), true);
  assert.equal(nextMinutes(7), 0, "whatever isn't one of them begins anew");
});

const type = (el, value) => { el.value = value; fire(el, "input"); };

test("what is set goes along with this task, and with no other", () => {
  const bounds = buildTaskBounds(() => {}, () => {});
  bounds.show(false);
  assert.equal(bounds.el.hidden, true, "nobody to start");
  bounds.show(true);
  assert.deepEqual([bounds.now(), bounds.words()], [NO_BOUNDS, ""]);
  const chips = () => bounds.el.byClass("asst-chip");
  fire(chips()[0], "click");
  const [only, keep] = bounds.el.byClass("bounds-line");
  type(only, "src/login");
  type(keep, ".env*, payments");
  fire(chips()[1], "click");
  // The time goes through its steps.
  fire(chips()[3], "click");
  fire(chips()[3], "click");
  assert.deepEqual(bounds.now(), { only: ["src/login"], keep: [".env*", "payments"], network: true, commands: false, minutes: 30 });
  assert.deepEqual([isBound(bounds.now()), boundsCount(bounds.now())], [true, 5]);
  assert.equal(bounds.words(), "In this task, work only in: src/login\nLeave these alone: .env*, payments", "the agent is told, too");
  fire(chips()[0], "click");
  assert.equal(chips()[0].textContent, "Bounds · 5", "folded, it says that there are some");
  bounds.sent();
  assert.deepEqual([bounds.now(), only.value, keep.value, bounds.words()], [NO_BOUNDS, "", "", ""]);
});

test("where an agent can't be asked before a call, only that it tells is promised", () => {
  const bounds = buildTaskBounds(() => {}, () => {});
  const said = () => bounds.el.byClass("bounds-asks")[0].children.slice(0, 2).map((chip) => chip.textContent);
  bounds.show(true, true);
  assert.deepEqual(said(), ["Asks before the network", "Asks before a command"]);
  bounds.show(true, false);
  assert.deepEqual(said(), ["Tells when it uses the network", "Tells when it runs a command"]);
});

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

test("a task that takes longer than it was given is told of once, and one that is done in time isn't", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  IslandBridge.boundsOf = async (id) => (id === "free" ? null : { ...NO_BOUNDS, minutes: 15, at: Date.now() - 60_000 });
  const told = [];
  whenLate((s, minutes) => told.push([s.id, minutes]));
  for (const id of ["slow", "quick", "free"]) boundsBegin(Object.assign(State.touch(id, "/w", id), { over: false }));
  await settle();
  mock.timers.tick(13 * 60_000);
  assert.deepEqual(told, []);
  State.session("quick").over = true;
  mock.timers.tick(2 * 60_000);
  assert.deepEqual(told, [["slow", 15]]);
  assert.deepEqual([State.session("slow").late, State.session("quick").late], [15, null]);
  // Another turn doesn't begin the clock anew.
  boundsBegin(State.session("slow"));
  await settle();
  mock.timers.tick(60 * 60_000);
  assert.equal(told.length, 1);
  mock.timers.reset();
});

test("what a turn changed outside its bounds is asked by the files themselves, and only where some were set", async () => {
  let asked = [];
  IslandBridge.boundsCrossed = async (_, at, files) => ((asked = files), files.filter((file) => file.startsWith("ci")));
  const r = { turned: { files: [{ file: "src/a.ts" }, { file: "ci.yml" }] }, outside: [] };
  const s = State.touch("bound", "/w", "w");
  await boundsCrossed(s, r);
  assert.deepEqual([asked, r.outside], [[], []]);
  s.bounds = { ...NO_BOUNDS, keep: ["ci.yml"] };
  await boundsCrossed(s, r);
  assert.deepEqual([asked, r.outside], [["src/a.ts", "ci.yml"], ["ci.yml"]]);
});
