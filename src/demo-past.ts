// Made-up past sessions, for the bubble and the settings page in a plain browser. Nobody's: no word in them is real.

import type { PastFound, PastPiece, PastWord } from "./core/past";

const DAY = 86_400_000;
const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

const ALL = {
  tr: [
    ["claude", "shop-web", 3, "Giriş testini düzelt, iki çalıştırmada bir kalıyor", "Bitti. Giriş testi artık var olmayan bir etiketi bekliyordu; şimdi alanı rolüyle arıyor ve art arda kırk kez geçti.", ["src/login.test.ts", "src/cart.ts"], 0],
    ["codex", "shop-web", 12, "Giriş sayfasının testi telefonda neden kalıyor", "Giriş düğmesi 28 piksel yüksekliğindeydi, test de ona basamıyordu. Artık 48 piksel.", ["src/login.css"], 0],
    ["gemini", "bank-api", 41, "Giriş testi neden ağ istiyor?", "Gerçek sunucuya soruyordu. Artık sahte olanı kullanıyor.", ["tests/server.ts", "tests/login.ts", "package.json", "README.md"], 3],
    ["claude", "bank-api", 130, "Testleri hızlandıralım", "…en yavaşı giriş testi: her seferinde tarayıcıyı baştan açıyor. Bir kez açıp hepsinde kullanırsak…", [], 0],
  ],
  en: [
    ["claude", "shop-web", 3, "Fix the login test, it fails on every second run", "Done. The login test waited for a label that isn't there any more; it looks for the field by its role now, and passed forty times in a row.", ["src/login.test.ts", "src/cart.ts"], 0],
    ["codex", "shop-web", 12, "Why does the login page's test fail on the phone", "The login button was 28 pixels high, and the test couldn't press it. It has 48 now.", ["src/login.css"], 0],
    ["gemini", "bank-api", 41, "Why does the login test need the network?", "It asked the real server. It uses the pretend one now.", ["tests/server.ts", "tests/login.ts", "package.json", "README.md"], 3],
    ["claude", "bank-api", 130, "Let's make the tests faster", "…the slowest is the login test: it opens the browser anew each time. If we open it once and use it for all…", [], 0],
  ],
} as const;
const LINE: Record<string, string> = { claude: "claude --resume", codex: "codex resume", gemini: "gemini --resume", qwen: "qwen --resume" };

const plain = (text: string) => text.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i");

/** `text` with what begins like one of the words marked. */
function marked(text: string, words: readonly PastWord[]): PastPiece[] {
  const stems = words.flatMap(({ stems }) => stems.map(plain));
  return (text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) ?? []).map((part) => (stems.some((stem) => plain(part).startsWith(stem)) ? { text: part, hit: true } : { text: part }));
}

export function pretendSessions(lang: string) {
  const all = ALL[lang === "tr" ? "tr" : "en"];
  const words: PastWord[] = [];
  const found = (): PastFound[] =>
    all.map(([agent, project, days, asked, place, files, others], i) => ({
      id: i + 1, agent, project, at: Date.now() - days * DAY, asked: marked(asked, words), place: marked(place, words), files: [...files], others,
      line: `${LINE[agent]} 00000000-0000-4000-8000-00000000000${i}`, opens: agent === "claude" || agent === "codex",
    })).filter((one) => [...one.asked, ...one.place].some((piece) => piece.hit));
  return {
    agents: ["claude", "codex", "gemini"],
    async search(its: PastWord[]): Promise<PastFound[]> {
      words.splice(0, words.length, ...its);
      await pause(500);
      return found();
    },
    async more(id: number): Promise<PastPiece[]> {
      const one = all[id - 1];
      return marked(`${one[3]}\n\n${one[4]}\n\n  ✓ 40/40`, words);
    },
    open: async (_id: number): Promise<void> => {},
  };
}
