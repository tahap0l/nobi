// Which language the settings window speaks: the `language` setting resolved
// against the system's language Rust reports at boot. In dev, `?lang=de`
// forces one (for screenshots) until the setting is changed here.

import { h } from "../ui/dom";
import { getLang, isLang, LANGS, resolveLang, setLang, setSystemLang, type Lang, type LangPref } from "../i18n/core";
import { api } from "./api";
import { t } from "./i18n";
import { app, devParam } from "./nav";
import { flush, settings, update } from "./store";
import { button, select } from "./ui";

let forced: Lang | null = null;

export async function initLanguage(system: Lang) {
  setSystemLang(system);
  const q = devParam("lang");
  forced = isLang(q) ? q : null;
  await applyLanguage();
}

/** Re-applies the setting; a no-op (no re-render) when the language is unchanged. */
export async function applyLanguage() {
  await setLang(forced ?? resolveLang(settings().language));
}

/**
 * Changes the preference. Rust localises its own strings (risk labels, notes,
 * errors) by the saved setting, so the save lands before anything is refetched.
 */
async function setLanguagePref(pref: LangPref) {
  forced = null;
  update((x) => (x.language = pref));
  await flush();
  await applyLanguage();
}

/**
 * Automatic, then every language by its own name. Under it, in a language
 * nobody of ours speaks from home, how it was translated and where to put it right.
 */
export function languagePicker(fk: string): HTMLElement {
  const names = Object.entries(LANGS) as [Lang, string][];
  const picker = select<LangPref>(
    [["auto", t("genel.langAuto", { lang: LANGS[app.systemLang] })], ...names],
    settings().language,
    (v) => void setLanguagePref(v),
    { fk, label: t("genel.langTitle"), cls: "select-lang" },
  );
  const ours = getLang() === "tr" || getLang() === "en";
  return h(
    "div",
    { class: "lang-pick" },
    picker,
    ours
      ? null
      : h(
          "p",
          { class: "row-hint lang-note" },
          h("span", { text: t("genel.langNote") }),
          button(t("genel.langReport"), { kind: "ghost", small: true, icon: "external", fk: `${fk}:report`, onClick: () => void api.openLocation("issues") }),
        ),
  );
}
