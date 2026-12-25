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
    new IntersectionObserver(([entry], io) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      then();
    }, { rootMargin: "500px" }).observe(el);
  }

  // ── Colours ───────────────────────────────────────────────────────────────
  const wear = (el, palette) => {
    for (const [name, value] of Object.entries(palette)) el.style.setProperty(name, value);
  };
  /** The light, and what it fills, are the mascot's by day and by night. A part of the page that keeps a tone of its own is lit by its own guest. */
  function dress() {
    const palette = engine.dress(theme, site.tone());
    wear(root, palette);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette["--bg"]);
    for (const part of document.querySelectorAll("[data-light]")) {
      const who = part.querySelector("[data-guest]")?.dataset.guest ?? "own";
      wear(part, engine.palette(who === "own" ? theme : who, part.dataset.light));
    }
  }
  dress();

  // ── Holding the lantern ───────────────────────────────────────────────────
  const scene = document.querySelector("[data-lantern]");
  const place = scene?.querySelector("[data-lantern-mascot]");
  const keeper = place && mount(place);
  const lantern = keeper && engine.lantern(scene, keeper, site);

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
    near(group, () => {
      for (const id of ids) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "head-choice";
        button.setAttribute("role", "radio");
        button.dataset.theme = id;
        button.append(engine.head(id, 64));
        button.addEventListener("click", () => choose(id));
        group.append(button);
        heads.push(button);
      }
      mark();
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
  face?.replaceChildren(engine.head(theme, 30));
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
