// "codex: fix the login test, at 3 am": a line to the mascot that says when (src/core/send-later.ts), in every language, and
// what the bubble makes of it (src/talk/send-off.ts). Nothing of it begins without its user's press.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.TZ = "Europe/Istanbul";
const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { laterOf, NO_LATERS, readLaters } = await import("../src/core/send-later.ts");
const { readWhen } = await import("../src/core/when.ts");
const { dayKey } = await import("../src/core/agenda.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { latersNow } = await import("../src/ui/launcher.ts");
const { SendOffs } = await import("../src/talk/send-off.ts");

/** Friday, eight in the evening. */
const NOW = new Date(2027, 0, 1, 20, 0, 0);
const HOUR = 3_600_000;
const WORKS = [{ id: "s1", name: "shop-web", calls: ["shop-web"] }, { id: "s2", name: "Codex · blog", calls: ["blog", "Codex"] }];
const two = (n) => String(n).padStart(2, "0");

/** What was cut off, in short, and what is left. */
function cut(line, lang) {
  const it = laterOf(line, NOW, lang, WORKS, ["shop-web", "nobi"]);
  if (!it) return null;
  const { later, rest } = it;
  if (later.on === "limit") return `limit | ${rest}`;
  if (later.on === "after") return `${later.name} (${later.session}) | ${rest}`;
  const { starts } = later;
  if (starts.on === "again") return `${starts.rule.every}${starts.rule.on ? `:${starts.rule.on}` : ""} ${starts.time} | ${rest}`;
  const at = new Date(starts.at);
  return `${dayKey(at).slice(5)} ${two(at.getHours())}:${two(at.getMinutes())} | ${rest}`;
}

/** For each language: a time, a limit, another session, a rhythm before a colon, and an end that is no beginning. */
const LINES = {
  en: ["codex: fix the login test, at 3 am", "codex: fix the login test when my limit resets", "codex: write the tests when shop-web is done", "every weekday at 9: look at last night's CI and tell me what broke", "codex: finish the report by 5 pm"],
  tr: ["codex: login testini düzelt, gece 3'te", "codex: login testini düzelt, limitim yenilenince", "codex: testleri yaz, shop-web bitince", "hafta içi her gün 9'da: gecenin CI'sine bak ve neyin kırıldığını söyle", "codex: raporu hazırla, 5'ten önce"],
  de: ["codex: repariere den Login-Test, um 3 Uhr nachts", "codex: repariere den Login-Test, wenn mein Limit zurückgesetzt wird", "codex: schreib die Tests, sobald shop-web fertig ist", "werktags um 9: schau dir die CI der letzten Nacht an", "codex: mach den Bericht fertig bis 17 Uhr"],
  es: ["codex: arregla el test de login, a las 3 de la mañana", "codex: arregla el test de login cuando se renueve mi límite", "codex: escribe los tests cuando termine shop-web", "entre semana a las 9: mira la CI de anoche y dime qué se rompió", "codex: termina el informe antes de las 17:00"],
  fr: ["codex : corrige le test de connexion, à 3h du matin", "codex : corrige le test de connexion dès que ma limite se renouvelle", "codex : écris les tests quand shop-web a fini", "en semaine à 9h : regarde la CI de la nuit et dis-moi ce qui a cassé", "codex : finis le rapport avant 17h"],
  it: ["codex: correggi il test di login, alle 3 di notte", "codex: correggi il test di login quando si rinnova il limite", "codex: scrivi i test quando shop-web ha finito", "nei giorni feriali alle 9: guarda la CI di stanotte e dimmi cosa si è rotto", "codex: finisci il rapporto entro le 17:00"],
  "pt-BR": ["codex: conserta o teste de login, às 3 da manhã", "codex: conserta o teste de login quando o limite renovar", "codex: escreve os testes quando shop-web terminar", "nos dias úteis às 9h: olha o CI da noite e me diz o que quebrou", "codex: termina o relatório até as 17:00"],
  nl: ["codex: repareer de logintest, om 3 uur 's nachts", "codex: repareer de logintest als mijn limiet is gereset", "codex: schrijf de tests zodra shop-web klaar is", "op werkdagen om 9 uur: kijk naar de CI van vannacht", "codex: maak het rapport af voor 17:00"],
  pl: ["codex: napraw test logowania, o 3 w nocy", "codex: napraw test logowania, gdy limit się odnowi", "codex: napisz testy, jak shop-web skończy", "w dni robocze o 9: sprawdź nocne CI i powiedz, co się zepsuło", "codex: skończ raport do 17:00"],
  ru: ["codex: почини тест входа, в 3 часа ночи", "codex: почини тест входа, когда лимит обновится", "codex: напиши тесты, когда shop-web закончит", "по будням в 9: посмотри ночной CI и скажи, что сломалось", "codex: закончи отчёт до 17:00"],
  uk: ["codex: полагодь тест входу, о 3 ночі", "codex: полагодь тест входу, коли ліміт оновиться", "codex: напиши тести, коли shop-web закінчить", "у будні о 9: подивися нічний CI і скажи, що зламалося", "codex: закінчи звіт до 17:00"],
  vi: ["codex: sửa bài test đăng nhập, lúc 3 giờ sáng", "codex: sửa bài test đăng nhập khi hạn mức được đặt lại", "codex: viết test khi shop-web xong", "các ngày trong tuần lúc 9 giờ: xem CI tối qua và cho tôi biết cái gì hỏng", "codex: làm xong báo cáo trước 17:00"],
  id: ["codex: perbaiki tes login, jam 3 pagi", "codex: perbaiki tes login kalau limitku sudah direset", "codex: tulis tesnya setelah shop-web selesai", "setiap hari kerja jam 9: lihat CI semalam dan bilang apa yang rusak", "codex: selesaikan laporan sebelum jam 17:00"],
  ja: ["codex: ログインテストを直して、午前3時に", "codex: ログインテストを直して、上限がリセットされたら", "shop-webが終わったら、codex: テストを書いて", "平日9時：昨夜のCIを見て、何が壊れたか教えて", "codex: 17時までにレポートを仕上げて"],
  ko: ["codex: 로그인 테스트 고쳐 줘, 새벽 3시에", "codex: 로그인 테스트 고쳐 줘, 한도가 초기화되면", "shop-web 끝나면 codex: 테스트 써 줘", "평일 9시: 어젯밤 CI를 보고 뭐가 깨졌는지 알려 줘", "codex: 보고서를 17시까지 끝내 줘"],
  "zh-Hans": ["codex：修复登录测试，凌晨3点", "codex：修复登录测试，额度重置后", "shop-web 完成后，codex：写测试", "工作日9点：看看昨晚的 CI，告诉我哪里坏了", "codex：把报告写完，17点之前"],
  "zh-Hant": ["codex：修復登入測試，凌晨3點", "codex：修復登入測試，額度重置後", "shop-web 完成後，codex：寫測試", "平日9點：看看昨晚的 CI，告訴我哪裡壞了", "codex：把報告寫完，17點之前"],
};

test("when it is to begin is read in all seventeen languages, and the rest stays as it was typed", () => {
  assert.deepEqual(Object.keys(LINES).sort(), Object.keys(LANGS).sort());
  for (const [lang, [time, limit, after, rhythm, end]] of Object.entries(LINES)) {
    const task = (line) => line.split(/[,，、]/)[0];
    assert.equal(cut(time, lang), `01-02 03:00 | ${task(time)}`, time);
    assert.match(cut(limit, lang) ?? "", /^limit \| codex/, limit);
    assert.ok(limit.startsWith(cut(limit, lang).slice("limit | ".length)), limit);
    assert.match(cut(after, lang) ?? "", /^shop-web \(s1\) \| codex/, after);
    assert.ok(after.includes(cut(after, lang).slice("shop-web (s1) | ".length)), after);
    assert.equal(cut(rhythm, lang), `week:1,2,3,4,5 09:00 | ${rhythm.slice(rhythm.search(/[:：]\s*/) + 1).trim()}`, rhythm);
    assert.equal(cut(end, lang), null, end);
  }
});

test("a number, a length and an hour the task is about are no time to begin", () => {
  for (const line of [
    "codex: change the opening time to 16:00", "codex: run the load test for 2 hours", "codex: wait 5 minutes", "codex: bump the version to 3",
    "codex: summarize the last 2 hours", "codex: keep the site up until 18:00", "codex: tell me when the meeting is over", "codex: write the report before tomorrow morning",
  ]) assert.equal(cut(line, "en"), null, line);
  for (const line of ["codex: raporu 5'e kadar bitir", "codex: açılış saatini 16:00 yap", "codex: yük testini 2 saat çalıştır", "codex: 5 dakika bekle"]) assert.equal(cut(line, "tr"), null, line);
});

test("it may stand first, and be said in English whatever else is spoken", () => {
  assert.equal(cut("tonight at 3, codex: run all the tests", "en"), "01-02 03:00 | codex: run all the tests");
  assert.equal(cut("in 2 hours ask claude to write the docs", "en"), "01-01 22:00 | ask claude to write the docs");
  assert.equal(cut("yarın sabah 9'da codex: testleri çalıştır", "tr"), "01-02 09:00 | codex: testleri çalıştır");
  assert.equal(cut("shop-web'in işi bitince codex'e söyle testleri yazsın", "tr"), "shop-web (s1) | codex'e söyle testleri yazsın");
  assert.equal(cut("codex: testleri yaz, when shop-web is done", "tr"), "shop-web (s1) | codex: testleri yaz");
  assert.equal(cut("codex: write the tests once Shop Web is done", "en"), "shop-web (s1) | codex: write the tests", "a name may be written with a space");
  assert.equal(cut("claude: write the tests when codex is done", "en"), "Codex · blog (s2) | claude: write the tests");
  assert.equal(cut("codex: write the tests once nobi is done", "en"), "nobi (null) | codex: write the tests", "nobody is at work there");
});

test("what was read for a note reads better for it: an hour before a colon, and three in the night", () => {
  const said = (line, lang) => { const w = readWhen(line, NOW, lang); return w && `${w.time} | ${w.text}`; };
  assert.equal(said("every weekday at 9: stand-up", "en"), "09:00 | stand-up");
  assert.equal(said("call the bank at 9: it's urgent", "en"), "21:00 | call the bank it's urgent");
  assert.equal(said("zadzwoń o 3 w nocy", "pl"), "03:00 | zadzwoń");
  assert.equal(said("새벽 3시에 약", "ko"), "03:00 | 약");
  assert.equal(said("凌晨3点吃药", "zh-Hans"), "03:00 | 吃药");
  assert.equal(said("深夜3時に薬", "ja"), "03:00 | 薬");
});

test("no look-behind: the web view of macOS 11 to 13.2 refuses it", () => {
  for (const file of ["send-later", "send-later-words", "starts", "planned", "planned-said"]) assert.ok(!/\(\?<[=!]/.test(readFileSync(new URL(`../src/core/${file}.ts`, import.meta.url), "utf8")), file);
});

test("the island says who is at work and when a limit is over, and nothing odd is taken for that", () => {
  State.sessions = [];
  const at = Date.now();
  const s = State.touch("s1", "/w/shop/.nobi/worktrees/fix-login", "Codex · shop · fix-login");
  Object.assign(s, { over: false, state: "working", agent: "Codex", tree: { of: "shop", name: "fix-login" } });
  State.touch("s2", "/w/blog", "blog");
  State.plans = { claude: { fiveHour: { used: 20, resetsAt: at + HOUR, at }, sevenDay: null, at } };
  const now = latersNow(at);
  assert.deepEqual(now, { works: [{ id: "s1", name: "Codex · shop · fix-login", calls: ["shop", "fix-login", "Codex"] }], resets: { claude: at + HOUR } });
  assert.deepEqual(readLaters(JSON.stringify({ works: ["x"], later: now })), now);
  for (const odd of ["nonsense", "{}", '{"later":{"works":[{"id":1}],"resets":{"claude":"soon"}}}', '{"later":{"works":"x"}}']) assert.deepEqual(readLaters(odd), NO_LATERS, odd);
  State.sessions = [];
  State.plans = {};
});

// ── In the bubble ────────────────────────────────────────────────────────────

const SENDS = { agents: [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }], last: "claude", places: [{ folder: "/w/shop-web", name: "shop-web" }, { folder: "/w/nobi", name: "nobi" }], habits: [] };
const reset = Date.now() + 2 * HOUR;
let did = [];
Bridge.launchPlace = async (folder) => ({ home: folder, from: "main", changes: 0, settings: [], left: [] });
Bridge.launchNote = async (wish) => (did.push(["starts", wish]), { tree: null });
Bridge.plannedPut = async (asked, files) => (did.push(["plans", asked, files]), { id: 5, all: [], masked: false });
Bridge.plannedDrop = async (id) => (did.push(["drops", id]), []);
await setLang("en");

beforeEach(() => (did = []));
const bubble = async (line) => {
  const offs = new SendOffs(() => {});
  offs.knows(SENDS, { works: WORKS, resets: { codex: reset } });
  offs.of(line);
  await new Promise((done) => setTimeout(done, 5));
  return { offs, off: offs.of(line), picks: () => offs.of(line).under.byTag("button").filter((b) => b.classList.contains("on")).map((b) => b.textContent), pick: (text) => fire(offs.of(line).under.byTag("button").find((b) => b.textContent === text), "click") };
};

test("under the line stands when, beside now, and the press plans it without starting anything", async () => {
  const { off, picks } = await bubble("codex: fix the login test in shop-web, when my limit resets");
  assert.deepEqual([off.sure, off.task], [true, "fix the login test"]);
  assert.match(picks()[0], /^When the limit resets · /);
  assert.deepEqual(picks().slice(1), ["Codex", "shop-web", "New worktree"]);
  const el = await off.start();
  assert.deepEqual(did, [["plans", {
    name: "", awake: false, when: { on: "limit", at: reset },
    wish: { folder: "/w/shop-web", prompt: "fix the login test", agent: "codex", tree: true, along: { settings: false, changes: false } },
  }, false]], "what lies in the island's launcher stays there");
  assert.match(el.textContent, /^Codex, shop-web: When the limit resets · /);
  fire(el.byTag("button")[0], "click");
  assert.deepEqual(did.at(-1), ["drops", 5]);
  assert.equal(el.textContent, "Taken back.");
});

test("now is one press away, and then it is told all that stands there", async () => {
  const line = "codex: find out why the server went down at 3 am";
  const { offs, off, picks, pick } = await bubble(line);
  assert.equal(off.task, "find out why the server went down");
  assert.match(picks()[0], /03:00$/);
  pick("Now");
  assert.equal(picks()[0], "Now");
  assert.equal(offs.of(line).task, "find out why the server went down at 3 am");
  await offs.of(line).start();
  assert.deepEqual(did.map(([what, { prompt }]) => [what, prompt]), [["starts", "find out why the server went down at 3 am"]]);
});

test("it may stand next to the agent, and a line that names nobody may be for whoever was sent off last", async () => {
  const middle = (await bubble("codex: at 3 am fix the login test in shop-web")).off;
  assert.equal(middle.task, "fix the login test");
  await middle.start();
  assert.deepEqual([did[0][1].wish.folder, did[0][1].when.on], ["/w/shop-web", "time"]);
  const { off, picks } = await bubble("every weekday at 9: look at last night's CI and tell me what broke");
  assert.deepEqual([off.sure, off.task, off.when], [false, "look at last night's CI and tell me what broke", "on weekdays, 09:00"], "it may be a note as well");
  assert.deepEqual(picks().slice(0, 2), ["on weekdays, 09:00", "Claude Code"]);
  assert.equal((await bubble("tomorrow 3 pm call the bank")).off, null, "and this is one");
  assert.equal((await bubble("remind me at 9 to call the bank")).off, null);
});

test("what nobody knows isn't planned, and nothing starts in its place", async () => {
  for (const [line, why] of [
    ["claude: go on with the cart when my limit resets", /^I don't know when Claude Code's limit resets\.$/],
    ["codex: write the tests once nobi is done", /^nobi isn't at work right now\.$/],
  ]) await assert.rejects((await bubble(line)).off.start(), ({ message }) => why.test(message), line);
  Bridge.plannedPut = async () => { throw new Error("planned_full"); };
  await assert.rejects((await bubble("codex: fix the login test, at 3 am")).off.start(), { message: "Ten can be scheduled at most." });
  assert.deepEqual(did, []);
});
