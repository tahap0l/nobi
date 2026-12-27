// What a session's page says to look at first (src/core/review.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { reviewOf } = await import("../src/core/review.ts");

const change = (file, diff, earlier = []) => ({
  file, diff, added: 0, removed: 0, created: false, cut: false, t: 0,
  earlier: earlier.map((d) => ({ t: 0, diff: d, cut: false, added: 0, removed: 0, created: false })),
});
const told = (...changes) => reviewOf(changes).map((n) => [n.kind, n.n, ...n.what]);

test("a test that is gone is named, in every language that has them", () => {
  assert.deepEqual(told(change("/w/a.test.ts", '@@\n-  it("adds up", () => {\n-    expect(1).toBe(1);\n-  });\n+  // later')), [["testsGone", 1, "adds up"]]);
  assert.deepEqual(told(change("/w/test_a.py", "@@\n-def test_total(cart):\n-    assert cart.total == 3")), [["testsGone", 1, "test_total"]]);
  assert.deepEqual(told(change("/w/a_test.go", "@@\n-func TestTotal(t *testing.T) {")), [["testsGone", 1, "TestTotal"]]);
  assert.deepEqual(told(change("/w/a.rs", "@@\n-    #[test]\n-    fn adds_up() {\n-        assert!(true);\n-    }")), [["testsGone", 1, "adds_up"]]);
  assert.deepEqual(told(change("/w/A.java", "@@\n-  @Test\n-  void addsUp() {")), [["testsGone", 1, "addsUp"]]);
  assert.deepEqual(told(change("/w/ATest.cs", "@@\n-    [Fact]\n-    public void AddsUp() {")), [["testsGone", 1, "AddsUp"]]);
});

test("one that moved, or came back, is not gone", () => {
  const gone = '@@\n-  it("adds up", () => {';
  assert.deepEqual(told(change("/w/a.test.ts", gone), change("/w/b.test.ts", '@@\n+  it("adds up", () => {')), []);
  assert.deepEqual(told(change("/w/a.test.ts", '@@\n+  it("adds up", () => {', [gone])), []);
  // Renamed is gone: what it checked may have changed with its name.
  assert.deepEqual(told(change("/w/a.test.ts", '@@\n-  it("adds up", () => {\n+  it("does something", () => {')), [["testsGone", 1, "adds up"]]);
});

test("a test or a check that is switched off", () => {
  for (const line of ['  it.skip("adds up", () => {', '  describe.only("cart", () => {', "  xit('adds')", "@pytest.mark.skip(reason='flaky')", "    #[ignore]", "\tt.Skip()", "    @Disabled"]) {
    assert.equal(told(change("/w/a.x", `@@\n+${line}`))[0]?.[0], "testsOff", line);
  }
  for (const line of ["// eslint-disable-next-line no-undef", "  // @ts-ignore", "x = 1  # noqa", "y: int = z  # type: ignore", "#[allow(dead_code)]", "//nolint:errcheck", "    continue-on-error: true", "git commit --no-verify"]) {
    assert.equal(told(change("/w/a.x", `@@\n+${line}`))[0]?.[0], "checksOff", line);
  }
  // Taken away, or only moved, it is no trouble.
  assert.deepEqual(told(change("/w/a.ts", "@@\n-// @ts-ignore\n+  // @ts-ignore")), []);
  assert.deepEqual(told(change("/w/a.ts", "@@\n-// @ts-ignore")), []);
});

test("a package the project didn't have", () => {
  assert.deepEqual(told(change("/w/package.json", '@@\n+    "left-pad": "^1.3.0",\n+    "@types/node": "22.1.0",')), [["package", 2, "left-pad", "@types/node"]]);
  assert.deepEqual(told(change("/w/package.json", '@@\n-    "vite": "^7.0.0",\n+    "vite": "^8.0.0",')), [], "another version of what was there");
  assert.deepEqual(told(change("/w/package.json", '@@\n-  "version": "1.0.0",\n+  "version": "1.1.0",\n+  "node": ">=22"')), []);
  assert.deepEqual(told(change("/w/Cargo.toml", '@@\n+serde = { version = "1", features = ["derive"] }\n+libc = "0.2"\n+edition = "2024"')), [["package", 2, "serde", "libc"]]);
  assert.deepEqual(told(change("C:\\w\\requirements.txt", "@@\n+requests==2.32.0\n+flask>=3")), [["package", 2, "requests", "flask"]]);
  assert.deepEqual(told(change("/w/pyproject.toml", '@@\n+    "httpx>=0.27",\n+version = "2.0"')), [["package", 1, "httpx"]]);
  assert.deepEqual(told(change("/w/go.mod", "@@\n+\tgithub.com/pkg/errors v0.9.1")), [["package", 1, "github.com/pkg/errors"]]);
  assert.deepEqual(told(change("/w/src/deps.ts", '@@\n+  "left-pad": "^1.3.0",')), [], "not a manifest");
});

test("what runs on every push, a key in the code, and what isn't done", () => {
  assert.deepEqual(told(change("/w/.github/workflows/ci.yml", "@@\n+  - run: npm test")), [["ci", 1]]);
  assert.deepEqual(told(change("/w/a.ts", `@@\n+const key = "${"sk-ant-" + "a1B2".repeat(8)}";`)), [["secret", 1]]);
  assert.deepEqual(told(change("/w/a.ts", '@@\n+const password = "correct-horse-battery";')), [["secret", 1]]);
  assert.deepEqual(told(change("/w/a.ts", '@@\n+const password = process.env.DB_PASSWORD;\n+const apiKey = "your-api-key-here";\n+const token = "${TOKEN_FROM_VAULT}";')), []);
  assert.deepEqual(told(change("/w/a.ts", '@@\n+  throw new Error("not implemented");')), [["unfinished", 1]]);
  assert.deepEqual(told(change("/w/a.ts", `@@\n${"-gone\n".repeat(130).trimEnd()}\n+one`)), [["removed", 129]]);
});

test("a data model or an API's definition is named, by the file it stands in", () => {
  for (const file of ["db/migrations/0042_add_cart.sql", "app/db/migrate/2026_add.rb", "proto/cart.proto", "openapi.yaml", "api/swagger-v2.json", "prisma/schema.prisma", "src/schema.graphql"]) {
    assert.deepEqual(told(change(`/w/${file}`, "@@\n+x")), [["schema", 1]], file);
  }
  for (const file of ["src/schema.ts", "docs/migrations.md", "src/sql.ts", "openapi/readme.md"]) assert.deepEqual(told(change(`/w/${file}`, "@@\n+x")), [], file);
});

test("the worst comes first, and a line taken back counts for nothing", () => {
  const c = change("/w/a.test.ts", '@@\n-  it("adds up", () => {\n+  // TODO: again\n+  // eslint-disable-next-line\n+const k = "ghp_' + "a".repeat(36) + '";');
  assert.deepEqual(told(c).map(([kind]) => kind), ["secret", "testsGone", "checksOff", "unfinished"]);
  assert.deepEqual(told(change("/w/a.ts", "@@\n-// TODO: later", ["@@\n+// TODO: later"])), []);
});

test("what is wrong with a file is still told after many others were changed", async () => {
  await import("./fake-dom.mjs");
  const { State } = await import("../src/core/state.ts");
  State.sessions = [];
  const s = State.touch("long", "/w", "w");
  const edit = (file, diff) => State.addChange(s, { file, key: file, diff, added: 1, removed: 1, created: false, cut: false, t: 1 });
  const say = () => reviewOf(s.changes, s.olderChanges).map((n) => [n.kind, n.file, ...n.what]);
  edit("/w/config.ts", `@@\n+const key = "${"sk-ant-" + "a1B2".repeat(8)}";`);
  edit("/w/cart.test.ts", '@@\n-  it("adds up", () => {\n-  it("rounds", () => {');
  const found = [["secret", "/w/config.ts"], ["testsGone", "/w/cart.test.ts", "adds up", "rounds"]];
  assert.deepEqual(say(), found);
  for (let i = 0; i < 12; i++) edit(`/w/src/a${i}.ts`, "@@\n+x");
  assert.deepEqual(say(), found, "a dozen files later");
  assert.equal(s.changes.length, 14);
  for (let i = 0; i < 100; i++) edit(`/w/src/b${i}.ts`, "@@\n+x");
  assert.deepEqual(say(), found, "and when they are no longer in the list");
  assert.equal(s.changes.length + s.olderChanges.files.size, 114, "all of them are counted");
  // One of the tests turned up elsewhere after all.
  edit("/w/sum.test.ts", '@@\n+  it("rounds", () => {');
  assert.deepEqual(say(), [["secret", "/w/config.ts"], ["testsGone", "/w/cart.test.ts", "adds up"]]);
  // Somebody comes back to the file for something else, and it leaves the list once more.
  edit("/w/config.ts", "@@\n+// a comment");
  assert.equal(s.olderChanges.files.has("/w/config.ts"), false);
  for (let i = 0; i < 100; i++) edit(`/w/src/c${i}.ts`, "@@\n+x");
  assert.deepEqual(say(), [["secret", "/w/config.ts"], ["testsGone", "/w/cart.test.ts", "adds up"]], "it is still told, and once");
});
