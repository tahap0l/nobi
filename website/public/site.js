// Nobi website: the island at the top of every page, the language and
// day-or-night buttons, and what the page knows of the visitor's system. Plain
// script, no build step. Every string is in i18n.js, which also chose the
// visitor's language and tone before the page was painted.

(() => {
  const root = document.documentElement;
  const I18N = window.NobiI18n;
  const { t, now } = I18N;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new Set();

  // ── Language and tone ─────────────────────────────────────────────────────
  function labels() {
    const { lang, tone } = now;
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
      const lang = now.lang === "tr" ? "en" : "tr";
      keep("nobi-lang", lang);
      change({ lang });
    });
  }
  for (const button of document.querySelectorAll("[data-tone-toggle]")) {
    button.addEventListener("click", () => {
      const tone = now.tone === "day" ? "night" : "day";
      keep("nobi-tone", tone);
      change({ tone });
    });
  }
  // The system turns to its other tone: the page goes along, unless the visitor chose one here.
  I18N.light.addEventListener("change", () => {
    const tone = I18N.decideTone();
    if (tone !== now.tone) change({ tone });
  });

  // ── The visitor's system ──────────────────────────────────────────────────
  /** The files of theirs are the open ones. */
  function yours() {
    const mine = document.querySelector(`[data-system="${now.os}"]`);
    if (!mine || mine.open) return;
    for (const other of document.querySelectorAll("[data-system]")) other.open = other === mine;
  }
  yours();
  // Browsers that report a reduced user agent still tell the architecture when asked.
  if (now.os === "linux") {
    navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then(({ architecture }) => {
      if (architecture === "arm") change({ os: null });
    }).catch(() => {});
  }
  // Nobi doesn't run on a phone: there the button sends the page on, to where it does.
  for (const link of document.querySelectorAll("[data-download]")) {
    link.addEventListener("click", (event) => {
      if (now.os !== "phone") return;
      event.preventDefault();
      navigator.share({ title: document.title, url: location.origin + I18N.base }).catch(() => {});
    });
  }

  // ── The island ────────────────────────────────────────────────────────────
  // Folded it says what waits for the visitor, or where on the page they are;
  // opened it is the way about. It is a <details>: without this it works too.
  const isle = document.querySelector("[data-isle]");
  const pill = isle?.querySelector("summary");
  const room = isle?.querySelector(".isle-room");
  const says = isle?.querySelector("[data-isle-says]");
  /** What the first screen has to say (until it does, what the page came with), and the part of the page that is being read. */
  const came = isle && { key: says.dataset.i18n, level: isle.dataset.level ?? "" };
  let waits = null;
  let part = null;

  // ── The name ──────────────────────────────────────────────────────────────
  /** The two eyes in it look where the pointer is, and the further off that is, the further to the side. */
  const names = document.querySelectorAll(".brand");
  let seen = null;
  const look = () => {
    const { x, y } = seen;
    seen = null;
    for (const el of names) {
      const box = el.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) continue;
      const dx = x - (box.left + box.width * 0.58);
      const dy = y - (box.top + box.height * 0.62);
      const far = Math.hypot(dx, dy);
      const much = far / (far + 60);
      el.style.setProperty("--look-x", ((dx / (far || 1)) * much).toFixed(2));
      el.style.setProperty("--look-y", ((dy / (far || 1)) * much).toFixed(2));
    }
  };
  addEventListener("pointermove", (event) => {
    if (still.matches || event.pointerType === "touch") return;
    if (!seen) requestAnimationFrame(look);
    seen = { x: event.clientX, y: event.clientY };
  }, { passive: true });

  /** Another word on the pill: it grows or shrinks to it, as the app's island does. */
  function say() {
    if (!isle) return;
    const here = part && part.dataset.name !== "isleWaits" ? { text: t(part.dataset.name), level: part.dataset.lamp ?? "" } : waits;
    const { text, level } = here ?? { text: t(came.key), level: came.level };
    if (level) isle.dataset.level = level;
    else delete isle.dataset.level;
    if (says.textContent === text) return;
    const was = pill.offsetWidth;
    says.textContent = text;
    if (isle.open || still.matches) return;
    const is = pill.offsetWidth;
    if (was !== is) pill.animate([{ width: `${was}px` }, { width: `${is}px` }], { duration: 560, easing: "cubic-bezier(.3,1.35,.45,1)" });
    says.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }

  if (isle) {
    let moving = null;
    /** It opens with a spring and folds without one (src/core/anim.ts, `Tracked`). */
    const turn = (open) => {
      if (isle.open === open) return;
      const was = isle.getBoundingClientRect();
      moving?.cancel();
      isle.open = open;
      if (still.matches) return;
      const is = isle.getBoundingClientRect();
      if (!open) isle.open = true;
      isle.style.overflow = "clip";
      const frames = [{ width: `${was.width}px`, height: `${was.height}px` }, { width: `${is.width}px`, height: `${is.height}px` }];
      moving = isle.animate(frames, open ? { duration: 520, easing: "cubic-bezier(.24,1.3,.4,1)" } : { duration: 300, easing: "cubic-bezier(.45,0,.2,1)" });
      room.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], { duration: open ? 260 : 160, fill: "both" });
      moving.onfinish = () => {
        isle.style.overflow = "";
        if (!open) isle.open = false;
      };
    };
    pill.addEventListener("click", (event) => {
      event.preventDefault();
      turn(!isle.open);
    });
    room.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("a")) turn(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !isle.open) return;
      turn(false);
      pill.focus();
    });
    // A press anywhere else folds it, and so does tabbing on.
    document.addEventListener("pointerdown", (event) => {
      if (isle.open && event.target instanceof Node && !isle.contains(event.target)) turn(false);
    });
    isle.addEventListener("focusout", (event) => {
      if (isle.open && event.relatedTarget instanceof Node && !isle.contains(event.relatedTarget)) turn(false);
    });

    // Which part of the page lies in the middle of the window.
    const parts = document.querySelectorAll("[data-name]");
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) part = entry.target;
      }
      for (const link of isle.querySelectorAll("a")) {
        if (part && link.hash === `#${part.id}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
      say();
    }, { rootMargin: "-45% 0px -50% 0px" });
    for (const one of parts) io.observe(one);
  }

  // Further down only the island stays at the top.
  const header = document.querySelector(".site-header");
  const above = document.querySelector("main");
  if (header && above) {
    let away = false;
    const look = () => {
      const is = scrollY > 120;
      if (is !== away) header.classList.toggle("is-away", (away = is));
    };
    addEventListener("scroll", look, { passive: true });
    look();
  }

  // ── What is further down ──────────────────────────────────────────────────
  // It is laid out after the first screen (styles.css): part by part when there
  // is time, or all of it for whoever wants to go somewhere, so that they get there.
  // Only then a way is one that is seen to be gone (data-whole: smooth).
  const rest = [...document.querySelectorAll("main > section ~ section")];
  const lay = () => {
    rest.shift()?.style.setProperty("content-visibility", "visible");
    if (!rest.length) root.dataset.whole = "";
  };
  const whole = () => { while (!("whole" in root.dataset)) lay(); };
  const idle = window.requestIdleCallback ?? ((then) => setTimeout(then, 200));
  const next = () => {
    lay();
    if (rest.length) idle(next, { timeout: 1500 });
  };
  addEventListener("load", () => idle(next, { timeout: 1500 }));
  // Who came for a part of it is brought there again, now that the way is known.
  if (location.hash) {
    whole();
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }
  document.addEventListener("click", (event) => event.target instanceof Element && event.target.closest('a[href*="#"]') && whole(), true);

  // ── What the page itself asked for ────────────────────────────────────────
  // It says of Nobi that it asks nobody by itself. Of itself it shows it: the
  // browser's own list of what it has loaded.
  const asked = document.querySelector("[data-asked]");
  function count() {
    const loaded = performance.getEntriesByType("resource").map(({ name }) => new URL(name));
    const hosts = new Set(loaded.map(({ host }) => host));
    // Were there ever another host in it, it would say nothing rather than something untrue.
    asked.hidden = !loaded.length || hosts.size !== 1 || !hosts.has(location.host);
    asked.textContent = t("checkPage").replace("{n}", loaded.length.toLocaleString(now.lang)).replace("{host}", location.host);
  }
  if (asked) {
    // At once, so that its line has its place; then as it is when somebody comes near.
    count();
    new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && count(), { threshold: 0 }).observe(asked.parentElement);
  }

  /** What the other scripts ask for. */
  window.NobiSite = {
    base: I18N.base,
    t,
    lang: () => now.lang,
    tone: () => now.tone,
    /** Runs after the language, the tone or the system changed. */
    onChange: (fn) => listeners.add(fn),
    /** The first screen's word for the island: how many wait, and how risky the one in the light is. */
    isle(text, level) {
      waits = { text, level };
      say();
    },
    keep,
  };

  listeners.add(() => {
    yours();
    say();
    if (asked && !asked.hidden) count();
  });
  labels();
  say();
})();
