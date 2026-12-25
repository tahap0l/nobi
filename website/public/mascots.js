// Who is on the pages: the keeper of the lantern, the one in the island at the
// top, the guests beside what they show, and the one that is loose. The app's
// own engine draws and moves them (website/mascot-engine.ts); without it the
// pages keep the still picture they came with. Whoever was picked is the pages'
// light too: their colours are its colours.

(() => {
  const engine = window.NobiEngine;
  const site = window.NobiSite;
  if (!engine || !site) return;
  const root = document.documentElement;
  const ids = engine.themes.map(({ id }) => id);
  const nameOf = (id) => engine.themes.find((one) => one.id === id)[site.lang()];

  const KEY = "nobi-demo-theme";
  function read() {
    try {
      const saved = localStorage.getItem(KEY);
      if (ids.includes(saved)) return saved;
    } catch { /* storage is optional */ }
    return "owl";
  }

  let theme = read();
  /** Those who are whoever was picked. A guest with a name of its own stays who it is. */
  const own = [];
  function mount(host, who = "own") {
    const one = engine.mount(host, who === "own" ? theme : who);
    if (who === "own") own.push(one);
    return one;
  }

  /** Once, when somebody comes near. */
  function near(el, then) {
    new IntersectionObserver((entries, io) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      io.disconnect();
      then();
    }, { rootMargin: "500px" }).observe(el);
  }

  // ── Colours ───────────────────────────────────────────────────────────────
  const wear = (el, palette) => {
    for (const [name, value] of Object.entries(palette)) el.style.setProperty(name, value);
  };
  /** The light, and what it fills, are the mascot's by day and by night. The owl's stand in tones.css: for them nothing is worked out anew. */
  function dress() {
    const palette = engine.dress(theme, site.tone());
    if (theme !== "owl") wear(root, palette);
    else for (const name of Object.keys(palette)) root.style.removeProperty(name);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette["--bg"]);
  }
  /** A part of the page that keeps a tone of its own is lit by its own guest. */
  for (const part of document.querySelectorAll("[data-light]")) near(part, () => wear(part, engine.palette(part.querySelector("[data-guest]").dataset.guest, part.dataset.light)));
  dress();

  // ── Holding the lantern ───────────────────────────────────────────────────
  // One thing after the other from here on, with room between them: the page stays at hand while it wakes up.
  const steps = [];
  const wake = () => {
    steps.shift()?.();
    if (steps.length) setTimeout(wake);
  };
  requestAnimationFrame(() => setTimeout(wake));

  const scene = document.querySelector("[data-lantern]");
  const place = scene?.querySelector("[data-lantern-mascot]");
  let [keeper, lantern] = [null, null];
  if (place) steps.push(() => { keeper = mount(place); }, () => { lantern = engine.lantern(scene, keeper, site); });

  // ── In the island at the top ──────────────────────────────────────────────
  const isle = document.querySelector("[data-isle]");
  const face = isle?.querySelector("[data-isle-face]");
  if (isle) {
    // The one inside is there when somebody is about to open it.
    let inside = false;
    const come = () => {
      if (inside) return;
      inside = true;
      mount(isle.querySelector("[data-isle-mascot]"));
    };
    for (const name of ["pointerenter", "focusin", "toggle"]) isle.addEventListener(name, come);
  }

  // ── Guests ────────────────────────────────────────────────────────────────
  const DOES = {
    read(one) {
      one.setMood("working");
      one.setActivity("read");
    },
    sleep: (one) => one.setMood("sleeping"),
  };
  const guests = new Map();
  for (const host of document.querySelectorAll("[data-guest]")) {
    near(host, () => {
      const one = mount(host, host.dataset.guest);
      guests.set(host, one);
      DOES[host.dataset.does]?.(one);
    });
  }
  const heap = document.querySelector("[data-hoard]");
  const hoard = heap && engine.hoard(heap, () => guests.get(heap.querySelector("[data-guest]")), site);

  // ── Picked: a radio group of heads, the arrow keys move the choice ────────
  const heads = [];
  for (const group of document.querySelectorAll("[data-heads]")) {
    // Their places are there from the start, so that nothing moves; they are drawn when somebody comes near.
    const places = ids.map((id) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "head-choice";
      button.setAttribute("role", "radio");
      button.dataset.theme = id;
      button.addEventListener("click", () => choose(id));
      return button;
    });
    group.append(...places);
    heads.push(...places);
    mark();
    near(group, () => {
      for (const button of places) button.append(engine.head(button.dataset.theme, 64));
    });
    group.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      const index = ids.indexOf(theme);
      let next = null;
      if (step) next = (index + step + ids.length) % ids.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = ids.length - 1;
      if (next == null) return;
      event.preventDefault();
      choose(ids[next]);
      group.querySelector(`[data-theme="${ids[next]}"]`)?.focus();
    });
  }
  function mark() {
    for (const button of heads) {
      const on = button.dataset.theme === theme;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
      button.title = nameOf(button.dataset.theme);
      button.setAttribute("aria-label", button.title);
    }
  }

  // ── Loose ─────────────────────────────────────────────────────────────────
  const field = document.querySelector("[data-flight]");
  let loose = null;
  const call = () => loose?.label(site.t("flyThrow").replace("{name}", nameOf(theme)));
  if (field) {
    near(field, () => {
      loose = engine.playground(field, theme);
      call();
    });
  }

  // ── The choice, everywhere ────────────────────────────────────────────────
  function apply(id) {
    theme = id;
    root.dataset.mascot = theme;
    for (const one of own) one.setTheme(theme);
    face?.replaceChildren(engine.head(theme, 30));
    dress();
    mark();
    lantern?.dress();
    loose?.setTheme(theme);
    call();
  }
  function choose(id) {
    if (id === theme) return;
    apply(id);
    site.keep(KEY, id);
  }

  root.dataset.mascot = theme;
  if (face) steps.unshift(() => face.replaceChildren(engine.head(theme, 30)));
  site.onChange(() => {
    dress();
    mark();
    lantern?.dress();
    hoard?.dress();
    call();
  });
  // Back from another page, or from the browser's cache: the last choice holds.
  addEventListener("pageshow", (event) => { if (event.persisted) apply(read()); });
})();
