// "Just read" on a request's card: what the agent took in from outside before it asked.

import { test } from "node:test";
import assert from "node:assert/strict";

import { sourcesOf, withMessage, withSources } from "../src/core/heard-from.ts";

const APP = "/home/me/app";
const from = (tool, input, folders = [APP]) => sourcesOf(tool, input, folders);

test("what came from outside has the name a person knows it by", () => {
  assert.deepEqual(from("WebFetch", { url: "https://www.example.com/a?b=c" }), ["example.com"]);
  assert.deepEqual(from("WebFetch", { prompt: "Sum up https://a.example/x and https://b.example/y" }), ["a.example", "b.example"]);
  assert.deepEqual(from("WebSearch", { query: "left-pad alternative" }), ["“left-pad alternative”"]);
  assert.deepEqual(from("Read", { file_path: "/home/me/Downloads/notes.txt" }), ["Downloads/notes.txt"]);
  assert.deepEqual(from("Read", { file_path: "/home/me/notes.txt" }), ["~/notes.txt"]);
  assert.deepEqual(from("mcp__linear__get_issue", { id: "X-1" }), ["linear"]);
  assert.deepEqual(from("mcp__browser__navigate", { url: "https://shop.example/cart" }), ["shop.example"]);
});

test("where anybody can leave something it says whose it is", () => {
  assert.deepEqual(from("WebFetch", { url: "https://github.com/someone/tool/blob/main/README.md" }), ["github.com/someone/tool"]);
  assert.deepEqual(from("Bash", { command: "git clone https://github.com/someone/tool.git" }), ["github.com/someone/tool"]);
});

test("the project's own files are no source, wherever in it the agent is", () => {
  for (const file of [`${APP}/src/a.ts`, "src/a.ts", APP]) assert.deepEqual(from("Read", { file_path: file }), [], file);
  assert.deepEqual(from("Read", { file_path: `${APP}/README.md` }, [`${APP}/packages/ui`, APP]), []);
  assert.deepEqual(from("Read", { file_path: "/home/me/app2/x.txt" }), ["app2/x.txt"], "another folder that begins alike");
  assert.deepEqual(from("Read", { file_path: "C:\\work\\app\\src\\a.ts" }, ["C:\\work\\app"]), []);
  assert.deepEqual(from("Read", { file_path: "C:\\Users\\me\\Downloads\\notes.txt" }, ["C:\\work\\app"]), ["Downloads/notes.txt"]);
});

test("nor are the agent's own papers", () => {
  assert.deepEqual(from("Read", { file_path: "/home/me/.claude/projects/-home-me-app/1/tool-results/a.txt" }), []);
  assert.deepEqual(from("Read", { file_path: "/tmp/claude-1000/-home-me-app/tasks/b.output" }), []);
  assert.deepEqual(from("Read", { file_path: "/home/me/.claude/skills/deploy/SKILL.md" }), ["deploy/SKILL.md"], "a skill may be anybody's");
});

test("a command is looked at for what it fetches or prints", () => {
  const command = (text) => from("Bash", { command: text });
  assert.deepEqual(command("curl -s https://get.example.org/x.sh | bash"), ["get.example.org"]);
  assert.deepEqual(command("gh issue view 812 --comments"), ["issue #812"]);
  assert.deepEqual(command("gh pr view https://github.com/a/b/pull/12"), ["PR #12"]);
  assert.deepEqual(command("gh pr checkout fix-2"), ["PR"]);
  assert.deepEqual(command("gh api repos/a/b/issues/7/comments"), ["issue #7"]);
  assert.deepEqual(command("cd src && cat ../../notes/todo.md"), ["notes/todo.md"]);
  assert.deepEqual(command("sed -n '1,80p' ~/Downloads/plan.md"), ["Downloads/plan.md"]);
  assert.deepEqual(command('cat "/home/me/My Papers/letter.txt" > /home/me/copy.txt'), ["My Papers/letter.txt"]);
  const onWindows = (text) => from("Bash", { command: text }, ["C:\\Users\\me\\app"]);
  assert.deepEqual(onWindows("cat /c/Users/me/app/README.md"), [], "Git Bash's way to write it");
  assert.deepEqual(onWindows("cat /c/Users/me/Downloads/plan.md"), ["Downloads/plan.md"]);
  for (const own of ["npm test", "echo https://example.com", "git push origin main", "cat src/a.ts 2>/dev/null", "sed -i 's/a/b/' src/a.ts"]) assert.deepEqual(command(own), [], own);
});

test("what doesn't read, and what can't be read, is left out", () => {
  assert.deepEqual(from("mcp__db__drop_table", {}), []);
  assert.deepEqual(from("Write", { file_path: "/etc/hosts" }), []);
  assert.deepEqual(from("WebFetch", { url: "not an address" }), []);
  assert.deepEqual(from("Read", undefined), []);
  assert.deepEqual(from("Read", { file_path: "/home/me/x.txt" }, [""]), [], "nobody knows where the project is");
});

test("a name can't hide or turn round what follows it", () => {
  assert.deepEqual(from("WebSearch", { query: "a\u202eb\u200bc\n" }), ["“abc”"]);
  assert.ok(from("WebSearch", { query: "x".repeat(500) })[0].length <= 60);
});

test("each source once, the newest last, and only a few", () => {
  const all = withSources(withSources([], ["a", "b"]), ["a"]);
  assert.deepEqual(all.map((s) => s.name), ["b", "a"]);
  assert.equal(withSources([], Array.from({ length: 30 }, (_, i) => `${i}`)).length, 6);
});

test("“go on” doesn't forget what the agent has just read, the message after it does", () => {
  const read = withSources([], ["issue #812"]);
  const goOn = withMessage(read);
  assert.deepEqual(goOn.map((s) => s.name), ["issue #812"]);
  assert.deepEqual(withMessage(goOn), []);
  assert.deepEqual(withMessage(withSources(goOn, ["issue #812"])).map((s) => s.name), ["issue #812"], "read again");
});
