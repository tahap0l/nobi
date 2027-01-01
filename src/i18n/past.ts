// What stands on a past session that was found (src/ui/found.ts), in the mascot's bubble and in Settings.

import { defineMessages } from "./core";

const tr = {
  "p.none": "Eşleşen oturum yok.",
  "p.looks": "Aranıyor",
  "p.open": "Yeniden aç",
  "p.opened": "Terminalde açıldı",
  "p.copy": "Komutu kopyala",
  "p.copied": "Kopyalandı",
  "p.failed": "Olmadı",
  // Beside a question: what was said there goes along with it.
  "p.ask": "Bununla sor",
  "p.given": "geçmiş bir oturumdan",
};

const en: Record<keyof typeof tr, string> = {
  "p.none": "No matching sessions.",
  "p.looks": "Searching",
  "p.open": "Open again",
  "p.opened": "Opened in the terminal",
  "p.copy": "Copy command",
  "p.copied": "Copied",
  "p.failed": "That didn't work",
  "p.ask": "Ask with this",
  "p.given": "from a past session",
};

export const p = defineMessages(tr, en);
