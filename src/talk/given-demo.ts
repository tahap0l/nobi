// For the pictures and the website: `talk.html?give=pdf|photo|word|table|paste|question|folder|zip|big` gives the
// mascot something without the app. The letter and its sender are made up.

import type { Errand, GivenFile } from "../core/given";
import { dayKey } from "../core/agenda";
import { getLang } from "../i18n/core";
import type { givenPlace } from "./given";

const said = (tr: string, en: string) => (getLang() === "tr" ? tr : en);

/** A letter as a camera sees it. */
async function letter(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [900, 1200];
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#cfc6b8";
  ctx.fillRect(0, 0, 900, 1200);
  ctx.rotate(0.02);
  ctx.fillStyle = "#fdfcf8";
  ctx.fillRect(60, 40, 790, 1120);
  ctx.fillStyle = "#2b3a67";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText("Stadtwerke Musterstadt", 120, 140);
  ctx.fillStyle = "#333";
  for (let i = 0; i < 16; i++) ctx.fillRect(120, 230 + i * 48, i % 5 === 4 ? 340 : 640 - (i % 3) * 40, 14);
  return new Promise((done) => canvas.toBlob((blob) => done(blob!), "image/jpeg"));
}

const FILES: Record<string, Partial<GivenFile> & Pick<GivenFile, "name" | "kind">> = {
  pdf: { name: "Stadtwerke Rechnung November.pdf", kind: "pdf", size: 240_000 },
  photo: { name: "IMG_2041.jpg", kind: "picture", size: 2_400_000 },
  word: { name: "Mietvertrag Entwurf.docx", kind: "text", size: 48_000 },
  table: { name: "elektrik 2026.xlsx", kind: "text", size: 18_000 },
  folder: { name: "Downloads", kind: "folder" },
  zip: { name: "fotoğraflar.zip", kind: "other", size: 84_000_000 },
  big: { name: "Katalog.pdf", kind: "pdf", size: 31_000_000 },
  many: { name: "Teklif 1.pdf", kind: "pdf", size: 310_000, more: 2 },
};

export function give(gift: ReturnType<typeof givenPlace>, what: string): void {
  if (what === "paste" || what === "question") {
    const text = what === "paste"
      ? "Dear Mr. Polat,\nthank you for you're mail. We has recieved the document and will answer you until the end of the next week.\nWith kind regards"
      : said("İki siteyi tek sunucuda\naynı anda nasıl yayınlarım?", "How do I serve two sites\nfrom one server at the same time?");
    const data = new DataTransfer();
    data.setData("text/plain", text);
    gift.paste(new ClipboardEvent("paste", { clipboardData: data }));
    return;
  }
  const file = FILES[what] ?? FILES.pdf;
  gift.file({ id: "demo", size: 0, more: 0, ...file }, { text: async () => ({ text: "Mietvertrag\n…", cut: what === "word" }), picture: async () => (await letter()).arrayBuffer() });
}

export function answerTo(errand: Errand): string {
  const day = new Date();
  day.setDate(day.getDate() + 20);
  const due = (lang: string) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).format(new Date(day.getTime() + 3 * 86_400_000));
  const last = due(getLang());
  switch (errand) {
    case "fix": return "Dear Mr. Polat,\nthank you for your mail. We have received the document and will answer you by the end of next week.\nWith kind regards";
    case "shorter": return "Dear Mr. Polat,\nthank you, we have the document and will answer by the end of next week.\nKind regards";
    case "translate": return said("Sayın Bay Polat,\ne-postanız için teşekkür ederiz. Belgeyi aldık, gelecek hafta sonuna kadar yanıt vereceğiz.\nSaygılarımızla", "Dear customer,\nfor the electricity you used in November we charge you €84.20.");
    case "words": return "Stadtwerke Musterstadt GmbH\nRechnung Nr. 2026-11873\nfür den Zeitraum vom 1. bis 30. November 2026 berechnen wir Ihnen 84,20 €.";
    case "watch": return said("- **Kendiliğinden uzuyor:** haber vermezsen bir yıl daha (“verlängert sich um ein Jahr”).\n- **Haber verme süresi üç ay.**\n- Kapora üç kira; iadesi için bir tarih yazmıyor.", "- **It renews itself** by a year if you say nothing (“verlängert sich um ein Jahr”).\n- **Notice is three months.**\n- The deposit is three rents, with no date for its return.");
    default:
      return `${said(`Stadtwerke Musterstadt'ın **kasım ayı elektrik faturası**. Senden **84,20 €** istiyorlar, son gün **${last}** (“bis zum ${due("de")}”).`, `**The electricity bill for November** from Stadtwerke Musterstadt. They want **€84.20** from you by **${last}** (“bis zum ${due("de")}”).`)}\n\n::do ${JSON.stringify({ note: said(`Stadtwerke'ye 84,20 € öde, son gün ${last}`, `Pay Stadtwerke €84.20 by ${last}`), date: dayKey(day), time: "09:00" })}`;
  }
}
