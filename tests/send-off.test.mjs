// "codex: fix the login test, in shop-web": who is to do what, and where (src/core/send-off.ts), in all seventeen languages.

import { test } from "node:test";
import assert from "node:assert/strict";

const { NO_SENDS, isFrom, readSends, sendOffOf } = await import("../src/core/send-off.ts");
const { SEND_WORDS } = await import("../src/core/send-off-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

const AGENTS = [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }, { id: "gemini", name: "Gemini CLI" }];
const PLACES = [{ folder: "/w/shop-web", name: "shop-web" }, { folder: "/w/blog", name: "blog" }, { folder: "/w/docs", name: "docs" }];
const of = (line, lang = "en", agents = AGENTS) => {
  const is = sendOffOf(line, agents, PLACES, lang);
  return is && [is.agent.id, is.task, is.folder?.replace("/w/", "") ?? null, is.sure];
};

test("who, what and where, as people say it in each language", () => {
  const lines = {
    en: [
      ["codex: fix the login test, in shop-web", "codex", "fix the login test", "shop-web"],
      ["ask claude to fix the login test in shop-web", "claude", "fix the login test", "shop-web"],
      ["Please have Claude Code update the docs page in the blog repo", "claude", "update the docs page", "blog"],
      ["in shop-web, tell codex to fix the login test", "codex", "fix the login test", "shop-web"],
      ["let gemini write the release notes", "gemini", "write the release notes", null],
      ["Codex, rename the cart module in shop web.", "codex", "rename the cart module", "shop-web"],
    ],
    tr: [
      ["codex: giriş testini düzelt, shop-web'de", "codex", "giriş testini düzelt", "shop-web"],
      ["claude'a shop-web'de giriş testini düzelttir", "claude", "giriş testini düzelttir", "shop-web"],
      ["claude giriş testini düzeltsin, blog'da", "claude", "giriş testini düzeltsin", "blog"],
      ["shop-web'deki giriş testini codex düzeltsin", null],
      ["gemini'ye söyle sürüm notlarını yazsın", "gemini", "sürüm notlarını yazsın", null],
      ["lütfen codex'e blog için arşiv sayfasını yaptır", "codex", "arşiv sayfasını yaptır", "blog"],
    ],
    de: [["sag Claude, er soll den Login-Test in shop-web reparieren", "claude", "den Login-Test in shop-web reparieren", "shop-web"], ["lass Codex den Login-Test reparieren, in shop-web", "codex", "den Login-Test reparieren", "shop-web"]],
    es: [["pídele a codex que arregle la prueba de inicio en shop-web", "codex", "arregle la prueba de inicio", "shop-web"]],
    fr: [["demande à codex de corriger le test de connexion dans shop-web", "codex", "corriger le test de connexion", "shop-web"]],
    it: [["chiedi a claude di sistemare il test di accesso in shop-web", "claude", "sistemare il test di accesso", "shop-web"]],
    nl: [["vraag codex om de inlogtest te repareren in shop-web", "codex", "de inlogtest te repareren", "shop-web"], ["laat Claude de inlogtest repareren", "claude", "de inlogtest repareren", null]],
    pl: [["powiedz Codexowi, żeby naprawił test logowania w shop-web", "codex", "naprawił test logowania", "shop-web"], ["niech claude poprawi test logowania", "claude", "poprawi test logowania", null]],
    "pt-BR": [["peça ao codex para corrigir o teste de login no shop-web", "codex", "corrigir o teste de login", "shop-web"]],
    ru: [["попроси codex исправить тест входа в shop-web", "codex", "исправить тест входа", "shop-web"], ["скажи claude, чтобы он исправил тест входа", "claude", "исправил тест входа", null]],
    uk: [["попроси codex виправити тест входу в shop-web", "codex", "виправити тест входу", "shop-web"]],
    id: [["minta codex untuk memperbaiki tes login di shop-web", "codex", "memperbaiki tes login", "shop-web"]],
    vi: [["nhờ codex sửa bài kiểm tra đăng nhập trong shop-web", "codex", "sửa bài kiểm tra đăng nhập", "shop-web"]],
    ja: [["Codexにshop-webのログインテストを直させて", "codex", "ログインテストを直させて", "shop-web"], ["codex：ログインテストを直して", "codex", "ログインテストを直して", null]],
    ko: [["코덱스: 로그인 테스트 고쳐줘", null], ["codex한테 shop-web에서 로그인 테스트를 고치라고 해줘", "codex", "로그인 테스트를 고치라고 해줘", "shop-web"]],
    "zh-Hans": [["让codex修复登录测试", "codex", "修复登录测试", null], ["在shop-web里让Codex修复登录测试", "codex", "修复登录测试", "shop-web"]],
    "zh-Hant": [["請 codex 修復登入測試", "codex", "修復登入測試", null]],
  };
  assert.deepEqual(Object.keys(lines).sort(), Object.keys(LANGS).sort());
  for (const [lang, all] of Object.entries(lines)) {
    for (const [line, agent, ...rest] of all) assert.deepEqual(of(line, lang), agent && [agent, ...rest, true], `${lang}: ${line}`);
  }
});

test("only those who are there and connected can be sent, whatever the line says", () => {
  assert.equal(of("ask claude to fix the login test", "en", AGENTS.slice(1)), null);
  assert.equal(of("ask cursor to fix the login test"), null);
  assert.equal(of("codex: fix the login test", "en", []), null);
});

test("what is no task for an agent stays what it was", () => {
  for (const line of [
    "codex", "codex:", "codex: go", "what is codex", "remind me to ask claude about the invoice", "ask claude what the capital of Peru is", "open codex", "call Claude at 5",
    "tell Ada to fix the login test", "note: codex is slow today", "codex is slow today",
  ]) assert.equal(of(line), null, line);
  for (const line of ["claude'a sor hava nasıl", "codex nedir", "claude ne zaman gelecek", "codex'i aç", "yarın 9'da claude toplantısı"]) assert.equal(of(line, "tr"), null, line);
});

test("what may mean it is one way to take the line, and not the first", () => {
  assert.deepEqual(of("fix the login test with codex in shop-web"), ["codex", "fix the login test", "shop-web", false]);
  assert.deepEqual(of("codex'e giriş testini ekle", "tr"), ["codex", "giriş testini ekle", null, false]);
  // A question goes to whoever answers in the bubble, too.
  assert.deepEqual(of("claude: why does the login test fail?"), ["claude", "why does the login test fail?", null, false]);
});

test("the message is what was typed: its lines, its signs and a project that is only mentioned stay in it", () => {
  assert.deepEqual(of("codex: fix these:\n- the login test\n- $(rm -rf ~) `x` && \"y\""), ["codex", "fix these:\n- the login test\n- $(rm -rf ~) `x` && \"y\"", null, true]);
  assert.deepEqual(of("codex: compare the cart of shop-web with the new design"), ["codex", "compare the cart of shop-web with the new design", "shop-web", true]);
  assert.deepEqual(of("codex: update the docs and the changelog"), ["codex", "update the docs and the changelog", null, true], "a word like any other is no project");
  assert.deepEqual(of("codex: fix the login test in docs"), ["codex", "fix the login test", "docs", true]);
});

test("a session is the one that was started by its agent, its folder and its time", () => {
  const NOW = 1_800_000_000_000;
  const sent = { agent: "claude", name: "Claude Code", home: "/w/shop", folder: "/w/shop", tree: "login-test" };
  const is = (to, s) => isFrom({ ...sent, ...to }, NOW, { agent: "", cwd: "/w/shop/.claude/worktrees/login-test", startedAt: NOW + 2_000, ...s });
  assert.equal(is({}, {}), true, "Claude Code made the worktree itself");
  assert.equal(is({ tree: null, folder: "C:\\w\\shop" }, { cwd: "C:\\w\\shop\\" }), true);
  assert.equal(is({}, { agent: "Codex" }), false);
  assert.equal(is({}, { cwd: "/w/shop/.claude/worktrees/other" }), false);
  assert.equal(is({}, { startedAt: NOW - 60_000 }), false, "it was there before");
  assert.equal(is({}, { startedAt: NOW + 3_600_000 }), false, "it is somebody's an hour later");
});

test("the bubble takes what the island says only in the shape it has", () => {
  const good = { agents: [{ id: "codex", name: "Codex" }], last: "codex", places: [{ folder: "/w/shop", name: "shop" }], habits: [["/w/shop", { here: true, along: [] }]] };
  assert.deepEqual(readSends(JSON.stringify({ works: [], sends: good })), good);
  assert.deepEqual(readSends("nonsense"), NO_SENDS);
  assert.deepEqual(readSends("{}"), NO_SENDS);
  const bad = { agents: [{ id: 1 }, null], last: 4, places: [{ folder: "relative", name: "x" }, { folder: "/w/a\nb", name: "y" }], habits: "no" };
  assert.deepEqual(readSends(JSON.stringify({ sends: bad })), NO_SENDS);
});

test("every form has an agent and a task in it, and is a pattern that can be read", () => {
  for (const [lang, words] of Object.entries(SEND_WORDS)) {
    assert.ok(words.before || words.after, `${lang} can't say where`);
    for (const form of [...words.tells, ...(words.maybe ?? [])]) {
      assert.match(form, /@/, `${lang}: ${form}`);
      assert.match(form, /…/, `${lang}: ${form}`);
      // No looking back: the oldest web view the app runs in can't.
      assert.doesNotMatch(form, /\(\?<[!=]/, `${lang}: ${form}`);
      assert.doesNotThrow(() => new RegExp(form.replace("@>", "x").replace("@", "x").replace("…", ".+"), "iu"), `${lang}: ${form}`);
    }
  }
});
