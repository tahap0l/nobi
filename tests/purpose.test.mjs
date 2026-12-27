import assert from "node:assert/strict";
import { test } from "node:test";

const { choosePurpose, foldedPages, PURPOSES } = await import("../src/core/purpose.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { TAB_IDS } = await import("../src/settings/nav.ts");

/** What a purpose may set: what is seen, and nothing that decides, guards, reaches out or listens. */
const SEEN = ["purpose", "buddy", "islandHidden", "editTicker", "saysMorning", "saysBack", "saysRain"];

const changed = (a, b) => Object.keys(a).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));

test("a purpose sets what is seen, and nothing that guards or reaches out", () => {
  // Everything as its owner may have it, other than it comes: what a purpose touched would show.
  const own = structuredClone(DEFAULT_SETTINGS);
  Object.assign(own, { brake: "critical", autoAllowMax: "none", inputGuard: false, mind: "off", toastEnabled: false, undoDays: 30, phoneApprovals: true, islandMedia: false, packageCheck: true, rules: [{ id: "x" }] });
  for (const purpose of PURPOSES) {
    const now = structuredClone(own);
    choosePurpose(now, purpose);
    assert.deepEqual(changed(own, now).filter((key) => !SEEN.includes(key)), [], purpose);
    assert.equal(now.purpose, purpose);
  }
});

test("each is the same wherever one comes from, and nobody has another's cards", () => {
  const of = (...way) => {
    const now = structuredClone(DEFAULT_SETTINGS);
    for (const purpose of way) choosePurpose(now, purpose);
    return now;
  };
  assert.deepEqual(of("minimal", "personal"), of("personal"));
  assert.deepEqual(of("developer", "minimal"), of("minimal"));
  const one = of("personal");
  one.islandHidden.push("day");
  assert.deepEqual(of("personal").islandHidden, ["system"]);
});

test("the menu keeps the way on, and as it was for whoever chose nothing", () => {
  assert.deepEqual(foldedPages(""), []);
  for (const purpose of PURPOSES) {
    const folded = foldedPages(purpose);
    assert.ok(folded.every((id) => TAB_IDS.includes(id)), purpose);
    assert.ok(!["genel", "ada", "bildirimler", "hakkinda"].some((id) => folded.includes(id)), purpose);
  }
  // Whoever has agents has them, and what guards them, at hand.
  for (const purpose of ["minimal", "developer"]) assert.ok(!["ajanlar", "guvenlik"].some((id) => foldedPages(purpose).includes(id)));
});
