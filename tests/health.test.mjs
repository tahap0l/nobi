// When Settings may say that all is well (src/settings/health.ts): once every connection was read, and the whole way from an
// agent to the island was tried. A check that failed is heard on the first page and in the side menu too.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { claudeWorks, standing, wholeWay } = await import("../src/settings/health.ts");

const EVENTS = ["PreToolUse", "PermissionRequest", "Stop"];
const report = (patch = {}) => ({
  installed: true, relayPath: "/r", relayExists: true, settingsPath: "/s", eventsInstalled: EVENTS, eventsMissing: [], stale: false,
  roundtripMs: 21, lastEvent: null, inputGuard: true, error: null, ...patch,
});

test("a check passes only where every part of the way does", () => {
  assert.equal(claudeWorks(report(), EVENTS), true);
  assert.equal(wholeWay(report()), true);
  for (const broken of [
    { installed: false }, { relayExists: false, roundtripMs: null }, { eventsMissing: ["Stop"] }, { stale: true }, { roundtripMs: null }, { error: "no" },
  ]) {
    assert.equal(claudeWorks(report(broken), EVENTS), false, JSON.stringify(broken));
    assert.equal(wholeWay(report(broken)), false, JSON.stringify(broken));
  }
  assert.equal(claudeWorks(report({ inputGuard: false }), EVENTS), false, "a click nobody can vouch for allows nothing");
  assert.equal(claudeWorks(report(), ["PreToolUse", "Stop"]), false, "no requests come");
  assert.equal(claudeWorks(report(), ["PermissionRequest", "Stop"]), false, "no questions come");
});

test("all is well only once that was looked at", () => {
  const known = { known: true, needs: 0, nobody: false, checks: { claude: true } };
  assert.equal(standing(known), "fine");
  assert.equal(standing({ ...known, known: false }), "checking", "nothing is read yet");
  assert.equal(standing({ ...known, checks: {} }), "checking", "no way was tried yet");
  assert.equal(standing({ ...known, checks: { claude: undefined } }), "checking");
  assert.equal(standing({ ...known, checks: { claude: false } }), "wrong", "the check failed");
  assert.equal(standing({ ...known, checks: { claude: true, codex: false } }), "wrong", "one of two does");
  assert.equal(standing({ ...known, needs: 1 }), "wrong");
  assert.equal(standing({ ...known, nobody: true, checks: {}, wanted: false }), "fine", "nobody is missed where none is wanted");
  // What is wrong is said before everything was looked at.
  assert.equal(standing({ ...known, known: false, needs: 1 }), "wrong");
  assert.equal(standing({ known: true, needs: 0, nobody: true, checks: {} }), "nobody", "no agent is connected: there is no way to try");
});
