// What scripts and agents say on the island, for the browser preview: made up. Here an answer goes nowhere, and what
// was answered or put away is gone.

import { took } from "./island/said";
import type { Island } from "./island/island";
import type { Said } from "./core/said";
import { State } from "./core/state";
import { ofRust as L } from "./i18n/of-rust";

const MIN = 60_000;
let last = 0;

function said(kind: Said["kind"], from: string, title: string, more: Partial<Said> = {}): Said {
  const now = Date.now();
  return {
    id: ++last, kind, from, place: "", title, body: "", at: now, until: kind === "ask" ? now + 10 * MIN : 0,
    options: [], text: false, percent: 0, parents: [], ...more,
  };
}

const migrate = () =>
  said("ask", "deploy.sh", L("Üretim veritabanı taşınsın mı?", "Migrate production?"), {
    place: "shop-api", parents: [1], body: L("12 tablo, yaklaşık bir dakika. Yedek 14:02'de alındı.", "12 tables, about a minute. The backup is from 14:02."),
  });
const where = (text = false) =>
  said("ask", "Claude Code", L("Hangi bölgede kuralım?", "Which region should it run in?"), {
    place: "shop-api", options: ["Frankfurt", "Paris", "Stockholm", "Virginia", "São Paulo"], text,
  });
const tag = () => said("ask", "release.py", L("Sürüm adı ne olsun?", "What should the release be called?"), { text: true, parents: [1] });
const long = () =>
  said("ask", L("gece-yedekleri-temizle-ve-raporla.sh", "clean-up-the-nightly-backups-and-report.sh"), L(
    "Son otuz günden eski gece yedekleri silinsin ve boşalan yer yeni arşive ayrılsın mı?",
    "Delete the nightly backups older than thirty days and use the space for the new archive?",
  ), {
    place: "infrastructure", text: true, parents: [1],
    options: L(
      "Evet, hepsini sil|Yalnızca altmış günden eskileri|Önce dış diske kopyala, sonra sil|Bu gece dokunma|Bana listesini göster",
      "Yes, delete all of them|Only those older than sixty days|Copy them to the external disk first|Leave them alone tonight|Show me the list",
    ).split("|"),
    body: Array.from({ length: 14 }, (_, i) => `backup-2026-${String(11 - (i >> 2)).padStart(2, "0")}-${String(28 - i).padStart(2, "0")}.tar.zst   ${(18.4 - i * 0.7).toFixed(1)} GB`).join("\n"),
  });

/** `&with=<yes|options|text|both|long|many|last>`: what is asked. */
export function askScene(island: Island, what: string | null): void {
  const scenes: Record<string, () => Said[]> = {
    options: () => [where()], text: () => [tag()], both: () => [where(true)], long: () => [long()], many: () => [migrate(), where(), tag()],
    last: () => [{ ...migrate(), until: Date.now() + 42_000 }],
  };
  const all = scenes[what ?? ""]?.() ?? [migrate()];
  took(island, { all, news: { id: all[0].id, sound: false, quiet: null } });
}

/** `&folded=<line|work|asks|quiet>`: what the pill makes of it; `&many`: more of it than there is room for. */
export function saidScene(island: Island, folded: string | null, many: boolean): void {
  const now = Date.now();
  const line = said("notify", "deploy.sh", L("Yayına alındı", "Deploy done"), {
    at: now - 2 * MIN, body: L("shop-api 2.14 dört sunucuda. Eski sürüm geri dönüş için on dakika daha duruyor.", "shop-api 2.14 on four servers. The old one stays for ten more minutes, to go back to."),
  });
  const work = said("progress", "make", L("Derleniyor", "Building"), { percent: 64, at: now - 40_000 });
  const others = [
    said("notify", "cron", L("Gece yedeği alındı", "Nightly backup done"), { at: now - 7 * MIN }),
    said("notify", "Codex", L("Testler geçti", "The tests pass"), { at: now - 5 * MIN, body: L("214 test, 38 saniye", "214 tests in 38 seconds") }),
  ];
  if (folded === "work") return took(island, { all: [work] });
  if (folded === "line") return took(island, { all: [line], news: { id: line.id, sound: false, quiet: null } });
  if (folded === "asks" || folded === "quiet") {
    const asks = migrate();
    return took(island, { all: [asks], news: { id: asks.id, sound: false, quiet: "hours" } });
  }
  const later = { ...where(), at: now - MIN };
  took(island, { all: many ? [...others, line, work, later, ...others.map((s) => ({ ...s, id: ++last }))] : [others[0], line, work] });
  if (many) State.askLater.add(later.id);
}
