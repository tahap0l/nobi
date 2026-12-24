// What the folded island is over what lies below it (src/island/way.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { form, gives, hasSay } = await import("../src/island/way.ts");

const ASIDE = { over: "aside", below: "nothing", film: false, rule: null, waits: false, called: false, sent: false, news: false, busy: false, rests: true, free: false };
const at = (more) => form({ ...ASIDE, ...more });
const [content, end, film] = [{ below: "content" }, { below: "end" }, { below: "content", film: true }];

test("unless it is in the way", () => {
  const row = (more) => [{}, content, end, film].map((below) => at({ ...below, ...more }));
  assert.deepEqual(row({ busy: true }), ["pill", "small", "line", "none"], "something goes on");
  assert.deepEqual(row({ busy: true, news: true }), ["pill", "pill", "line", "none"], "an agent is done");
  assert.deepEqual(row({}), ["none", "none", "none", "none"], "nothing goes on");
  assert.deepEqual(row({ rests: false }), ["pill", "small", "line", "none"], "and it shows the time meanwhile");
  assert.deepEqual(row({ waits: true, busy: true }), ["pill", "small", "small", "small"], "something waits for the user");
});

test("always", () => {
  const row = (more) => [{}, content, end, film].map((below) => at({ over: "front", ...below, ...more }));
  for (const more of [{ busy: true }, { news: true }, { waits: true }, { rests: false }]) assert.deepEqual(row(more), ["pill", "pill", "pill", "pill"], JSON.stringify(more));
  assert.deepEqual(row({}), ["none", "none", "none", "none"], "into the edge, as ever");
});

test("only when needed", () => {
  const row = (more) => [{}, content, end, film].map((below) => at({ over: "needed", ...below, ...more }));
  assert.deepEqual(row({ busy: true }), ["none", "none", "none", "none"]);
  assert.deepEqual(row({ rests: false }), ["none", "none", "none", "none"]);
  assert.deepEqual(row({ news: true }), ["pill", "pill", "line", "none"]);
  assert.deepEqual(row({ waits: true }), ["pill", "small", "small", "small"]);
});

test("a free one leaves a dot where another leaves a line, or nothing", () => {
  const row = (more) => [{}, content, end, film].map((below) => at({ free: true, ...below, ...more }));
  assert.deepEqual(row({ busy: true }), ["pill", "small", "dot", "none"]);
  assert.deepEqual(row({}), ["dot", "dot", "dot", "none"], "there is no edge to look for it");
});

test("what the user has said of a program", () => {
  const says = (rule, more) => at({ rule, ...more });
  assert.equal(says("stay", { ...end, busy: true }), "pill", "always there");
  assert.equal(says("stay", { ...end, busy: true, over: "needed" }), "pill");
  assert.equal(says("small", { busy: true }), "small", "never more than small");
  assert.equal(says("small", { ...content, news: true }), "small");
  assert.equal(says("small", { ...end, busy: true }), "line", "and less where it would be in the way");
  assert.equal(says("small", { ...end, busy: true, over: "front" }), "small");
  assert.equal(says("hide", { news: true, busy: true, rests: false, over: "front" }), "none");
  for (const rule of ["small", "hide"]) for (const over of ["front", "aside", "needed"]) assert.equal(says(rule, { over, waits: true }), "small");
});

test("sent away, by its menu or with the wheel", () => {
  const row = (more) => [{}, content, end, film].map((below) => at({ sent: true, called: true, busy: true, ...below, ...more }));
  assert.deepEqual(row({}), ["none", "none", "none", "none"], "though the pointer is still on it");
  assert.deepEqual(row({ free: true }), ["dot", "dot", "dot", "none"], "there is something to find it by");
  assert.deepEqual(row({ waits: true }), ["small", "small", "small", "small"], "what waits for the user stays in sight");
  const wheel = (over, rule = null) => [{}, content, end, film].map((below) => gives({ below: "nothing", film: false, rule, ...below }, over));
  for (const over of ["aside", "needed"]) assert.deepEqual(wheel(over), [false, true, true, true], "the wheel is meant for what is below");
  assert.deepEqual(wheel("front"), [false, false, false, false]);
  assert.deepEqual(wheel("aside", "stay"), [false, false, false, false]);
});

test("in a Wayland session there is nothing to choose, but for whoever has chosen it only when needed", () => {
  for (const over of ["front", "aside", "needed"]) assert.equal(hasSay(over, false), true);
  assert.deepEqual(["front", "aside", "needed"].map((over) => hasSay(over, true)), [false, false, true]);
});

test("in every case", () => {
  const cases = [{}];
  const all = (name, values) => { for (const one of cases.splice(0)) for (const v of values) cases.push({ ...one, [name]: v }); };
  all("over", ["front", "aside", "needed"]);
  all("below", ["nothing", "content", "end"]);
  all("rule", [null, "stay", "small", "hide"]);
  for (const name of ["film", "waits", "called", "sent", "news", "busy", "rests", "free"]) all(name, [false, true]);
  const size = ["none", "dot", "line", "small", "pill"];
  for (const f of cases) {
    const is = form(f);
    const what = `${is}: ${JSON.stringify(f)}`;
    if (f.waits) assert.ok(["small", "pill"].includes(is), `what waits is always seen, ${what}`);
    if (f.called && !f.sent) assert.equal(is, "pill", `whoever is at it has all of it, ${what}`);
    if (is === "line") assert.ok(!f.free, what);
    if (is === "dot") assert.ok(f.free, what);
    // The more lies below, the less there is of it.
    if (f.below !== "end") assert.ok(size.indexOf(form({ ...f, below: "end" })) <= size.indexOf(is), `more below makes it larger, ${what}`);
    if (!f.film) assert.ok(size.indexOf(form({ ...f, film: true })) <= size.indexOf(is), `a film makes it larger, ${what}`);
    // Always in front, it is as it was before 4.6.4.
    if (f.over === "front" && !f.rule && !f.free && !f.sent) assert.equal(is, f.called || f.waits || f.news || f.busy || !f.rests ? "pill" : "none", what);
  }
});
