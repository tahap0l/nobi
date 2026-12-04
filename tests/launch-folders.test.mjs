// The folders the island offers for a new Claude Code session
// (src/core/launch-folders.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  REMEMBERED_FOLDERS, folderLabels, offeredFolders, plausibleFolder, readFolders, rememberFolder,
} from "../src/core/launch-folders.ts";

test("only a whole path on one line is a folder to offer", () => {
  assert.ok(plausibleFolder("/home/dev/app"));
  assert.ok(plausibleFolder("C:\\Users\\dev\\app"));
  assert.ok(plausibleFolder("d:/work"));
  assert.ok(!plausibleFolder("app"), "relative");
  assert.ok(!plausibleFolder("\\\\server\\share"), "a network path");
  assert.ok(!plausibleFolder("/home/dev/app\n"), "a control character");
  assert.ok(!plausibleFolder(""));
  assert.ok(!plausibleFolder(42));
});

test("a folder a session started in goes first, once, and the list stays short", () => {
  let list = [];
  list = rememberFolder(list, "/srv/a");
  list = rememberFolder(list, "/srv/b");
  list = rememberFolder(list, "/srv/a/");
  assert.deepEqual(list, ["/srv/a/", "/srv/b"]);
  for (let i = 0; i < 20; i++) list = rememberFolder(list, `/srv/p${i}`);
  assert.equal(list.length, REMEMBERED_FOLDERS);
  assert.equal(list[0], "/srv/p19");
  assert.deepEqual(rememberFolder(["/srv/a"], "relative"), ["/srv/a"]);
});

test("what storage held is read back as folders, and nothing else", () => {
  assert.deepEqual(readFolders(null), []);
  assert.deepEqual(readFolders("not json"), []);
  assert.deepEqual(readFolders('{"a":1}'), []);
  assert.deepEqual(readFolders('["/srv/a", 3, "rel", "C:\\\\x"]'), ["/srv/a", "C:\\x"]);
});

test("remembered folders come first, then the sessions' newest first, the chosen one always shown", () => {
  const sessions = [
    { cwd: "/srv/old", lastEventAt: 1 },
    { cwd: "/srv/new", lastEventAt: 9 },
    { cwd: "/srv/a", lastEventAt: 5 },
    { cwd: "", lastEventAt: 7 },
  ];
  assert.deepEqual(offeredFolders(["/srv/a", "/srv/b"], sessions, null), ["/srv/a", "/srv/b", "/srv/new", "/srv/old"]);
  assert.deepEqual(offeredFolders([], sessions, null, 2), ["/srv/new", "/srv/a"]);
  // Picked with "Other folder…": shown, in front.
  assert.deepEqual(offeredFolders(["/srv/a", "/srv/b"], sessions, "/home/x", 3), ["/home/x", "/srv/a", "/srv/b"]);
  // Already shown: nothing moves.
  assert.deepEqual(offeredFolders(["/srv/a", "/srv/b"], [], "/srv/b"), ["/srv/a", "/srv/b"]);
});

test("folders that share a name are told apart by their parent", () => {
  const labels = folderLabels(["/srv/one/app", "/srv/two/app/", "/srv/web", "C:\\work\\api", "D:\\old\\api"]);
  assert.equal(labels.get("/srv/one/app"), "one/app");
  assert.equal(labels.get("/srv/two/app/"), "two/app");
  assert.equal(labels.get("/srv/web"), "web");
  assert.equal(labels.get("C:\\work\\api"), "work\\api");
  assert.equal(labels.get("D:\\old\\api"), "old\\api");
});
