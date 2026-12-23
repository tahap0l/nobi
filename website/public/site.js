// Nobi website: the language and day-or-night buttons, the menu, the topic
// lists and the small motions. Plain script, no build step. Every string is in
// i18n.js, which also chose the visitor's language and tone before the page was
// painted.

const root = document.documentElement;
const I18N = window.NobiI18n;
const { t } = I18N;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const listeners = new Set();

/** What the other scripts ask for. */
window.NobiSite = {
  base: I18N.base,
  t,
  lang: () => I18N.now.lang,
  tone: () => I18N.now.tone,
  /** Runs after the language or the tone changed. */
  onChange: (fn) => listeners.add(fn),
  /** Lets the corner companion show, once a mascot stands in it. */
  showCompanion: () => {},
};

// ── Language and tone ───────────────────────────────────────────────────────
function labels() {
  const { lang, tone } = I18N.now;
  for (const button of document.querySelectorAll("[data-language-toggle]")) {
    const other = lang === "tr" ? "en" : "tr";
    button.textContent = other.toUpperCase();
    button.lang = other;
    button.setAttribute("aria-label", t("langLabel"));
  }
  for (const button of document.querySelectorAll("[data-tone-toggle]")) {
    const label = t(tone === "day" ? "toneNight" : "toneDay");
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  labelDownload();
  syncMenu();
}

function change(next) {
  I18N.apply(next);
  labels();
  for (const fn of listeners) fn();
}

function keep(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage is optional */ }
}

for (const button of document.querySelectorAll("[data-language-toggle]")) {
  button.addEventListener("click", () => {
    const lang = I18N.now.lang === "tr" ? "en" : "tr";
    keep("nobi-lang", lang);
    change({ lang });
  });
}
for (const button of document.querySelectorAll("[data-tone-toggle]")) {
  button.addEventListener("click", () => {
    const tone = I18N.now.tone === "day" ? "night" : "day";
    keep("nobi-tone", tone);
    change({ tone });
  });
}
// The system turns to its other tone: the page goes along, unless the visitor chose one here.
I18N.light.addEventListener("change", () => {
  const tone = I18N.decideTone();
  if (tone !== I18N.now.tone) change({ tone });
});

// ── Download button: name the visitor's system ──────────────────────────────
function detectOs() {
  const platform = `${navigator.userAgentData?.platform ?? ""} ${navigator.platform ?? ""}`;
  const all = `${platform} ${navigator.userAgent}`.toLowerCase();
  // Phones, tablets and Chromebooks can't run the app: no system is named.
  if (navigator.userAgentData?.mobile || /android|iphone|ipad|ipod|cros/.test(all)) return null;
  // iPadOS asks for desktop pages as a Mac; its touch screen gives it away.
  if (all.includes("mac") && navigator.maxTouchPoints > 1) return null;
  if (all.includes("win")) return "windows";
  if (all.includes("mac")) return "mac";
  // The Linux packages are x86-64 only.
  if (/linux|x11/.test(all)) return /aarch64|armv|arm64/.test(all) ? null : "linux";
  return null;
}
let OS = detectOs();
const OS_NAMES = { windows: "Windows", mac: "macOS", linux: "Linux" };
function labelDownload() {
  const label = document.querySelector("[data-os-label]");
  if (label) label.textContent = OS ? t("downloadFor").replace("{os}", OS_NAMES[OS]) : t("download");
  for (const card of document.querySelectorAll(".os-card")) card.classList.toggle("is-yours", card.dataset.os === OS);
}
// Browsers that report a reduced user agent still tell the architecture when asked.
if (OS === "linux") {
  navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then(({ architecture }) => {
    if (architecture === "arm") {
      OS = null;
      labelDownload();
    }
  }).catch(() => {});
}

// ── Header, menu ────────────────────────────────────────────────────────────
const header = document.querySelector(".site-header");
const onScroll = () => header?.classList.toggle("is-scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav-links");
const menuOpen = () => !!nav?.classList.contains("is-open");
function syncMenu() {
  if (!menuButton) return;
  const open = menuOpen();
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.querySelector("[data-menu-label]").textContent = t(open ? "menuClose" : "menu");
}
function setMenu(open) {
  nav?.classList.toggle("is-open", open);
  syncMenu();
}
menuButton?.addEventListener("click", () => setMenu(!menuOpen()));
nav?.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !menuOpen()) return;
  setMenu(false);
  menuButton?.focus();
});
// A tap anywhere else closes it, as does growing past the phone layout.
document.addEventListener("pointerdown", (event) => {
  if (!menuOpen() || !(event.target instanceof Node)) return;
  if (nav.contains(event.target) || menuButton?.contains(event.target)) return;
  setMenu(false);
});
matchMedia("(min-width: 861px)").addEventListener("change", (event) => {
  if (event.matches) setMenu(false);
});

// ── Topics: beside the list there is room for one picture ───────────────────
// `<details name>` keeps one open where the browser knows it; this does it
// everywhere, and keeps the last one from closing while its picture stands
// beside the list (below 1021 px it stands under the text, and may close).
const beside = matchMedia("(min-width: 1021px)");
for (const list of document.querySelectorAll("[data-topics]")) {
  const topics = [...list.querySelectorAll(".topic")];
  for (const topic of topics) {
    topic.querySelector("summary").addEventListener("click", (event) => {
      if (topic.open && beside.matches) event.preventDefault();
    });
    topic.addEventListener("toggle", () => {
      if (topic.open) for (const other of topics) if (other !== topic) other.open = false;
    });
  }
}
beside.addEventListener("change", () => {
  if (!beside.matches) return;
  for (const list of document.querySelectorAll("[data-topics]")) {
    if (!list.querySelector(".topic[open]")) list.querySelector(".topic").open = true;
  }
});

// ── The cards' pictures: one tab each ───────────────────────────────────────
const carousel = document.querySelector("[data-carousel]");
const tabs = [...document.querySelectorAll("[data-carousel-tabs] button")];
tabs.forEach((tab, index) => tab.addEventListener("click", () => {
  carousel.querySelectorAll("img").forEach((image, i) => image.classList.toggle("on", i === index));
  tabs.forEach((other) => other.setAttribute("aria-pressed", String(other === tab)));
}));

// ── The lantern's beam leans to the pointer ─────────────────────────────────
// A few degrees only, and only while the lantern is on screen: the light stays
// on the words. The mascot's eyes follow the pointer on their own (the engine).
const lantern = document.querySelector("[data-lantern]");
if (lantern && matchMedia("(hover: hover) and (min-width: 681px)").matches && !reduced.matches) {
  addEventListener("pointermove", (event) => {
    const box = lantern.getBoundingClientRect();
    if (box.bottom < 0) return;
    const angle = Math.atan2(event.clientY - (box.top + box.height * 0.44), Math.max(260, event.clientX - (box.left + box.width / 2)));
    const lean = Math.max(-9, Math.min(13, (angle * 180) / Math.PI * 0.5));
    lantern.style.setProperty("--aim", `${(90 + lean).toFixed(1)}deg`);
  }, { passive: true });
}

// ── Mascot companion ────────────────────────────────────────────────────────
// Shown once the app's mascot stands in it (mascots.js), and only where no other
// mascot is on screen: the lantern's, the live island's, the show's, the last
// one. Where the window has no free margin for it, it also steps away while the
// page scrolls down and comes back on the way up, so it never sits on the text
// being read.
const companion = document.querySelector(".companion");
if (companion && "IntersectionObserver" in window) {
  // Below this width the corner overlaps the content column (styles.css, .container).
  const narrow = matchMedia("(max-width: 1399px)");
  const onScreen = new Set();
  let live = false;
  let ducked = false;
  let hideTimer = 0;
  const update = () => {
    const away = !live || onScreen.size > 0 || ducked;
    if (away === companion.classList.contains("is-away") && companion.hidden === away) return;
    clearTimeout(hideTimer);
    if (away) {
      companion.classList.add("is-away");
      // Out of the tab order and the accessibility tree once it has faded.
      hideTimer = setTimeout(() => { companion.hidden = true; }, 320);
    } else {
      companion.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => companion.classList.remove("is-away")));
    }
  };
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) onScreen.add(entry.target);
      else onScreen.delete(entry.target);
    }
    update();
  }, { rootMargin: "-60px 0px -60px 0px" });
  for (const other of document.querySelectorAll("[data-lantern], [data-desk], [data-mascot-show], .closing")) io.observe(other);
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY;
    if (!narrow.matches) ducked = false;
    else if (y > lastY + 8) ducked = true;
    else if (y < lastY - 8) ducked = false;
    lastY = y;
    update();
  }, { passive: true });
  window.NobiSite.showCompanion = () => {
    live = true;
    update();
  };
}

labels();
