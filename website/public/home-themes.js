// The site's mascot: the corner companion, the closing call to action, the
// hero's picker and the tile that shows what a mascot does. A mascot also tints
// the page's accents (home-themes.css). The app's own engine draws them all
// (website/mascot-engine.ts); without it the owl in index.html stays, and the
// pickers and the tile's buttons never appear.

(() => {
  const engine = window.NobiEngine;
  const site = window.NobiSite;
  if (!engine || !site) return;
  const ids = engine.themes.map((mascot) => mascot.id);
  const nameOf = (id) => engine.themes.find((mascot) => mascot.id === id)[site.lang()];

  const KEY = "nobi-demo-theme";
  function read() {
    try {
      const saved = localStorage.getItem(KEY);
      if (ids.includes(saved)) return saved;
    } catch { /* storage is optional */ }
    return "owl";
  }
  function save(id) {
    try { localStorage.setItem(KEY, id); } catch { /* storage is optional */ }
  }

  let theme = read();
  /** Every live mascot on the page. */
  const live = [];
  function mount(host) {
    const mascot = engine.mount(host, theme);
    host.classList.add("is-live");
    live.push(mascot);
    return mascot;
  }

  // ── The companion and the closing call to action ──────────────────────────
  const companion = document.querySelector(".owl-companion");
  const perch = document.createElement("span");
  perch.className = "home-mascot";
  companion.querySelector(".owl-art")?.remove();
  companion.append(perch);
  companion.classList.add("is-live");
  const friend = mount(perch);
  companion.addEventListener("click", () => {
    friend.wave();
    friend.emote("happy");
  });
  const ctaHost = document.querySelector("[data-cta-mascot]");
  if (ctaHost) {
    const host = mount(ctaHost);
    ctaHost.closest(".cta")?.querySelector(".button-primary")?.addEventListener("pointerenter", () => host.wave());
  }

  // ── Pickers: radio groups of heads, arrow keys move the choice ────────────
  /** Every head on the page that chooses a mascot. */
  const heads = [];
  function fill(group, size) {
    for (const id of ids) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "theme-choice";
      button.setAttribute("role", "radio");
      button.dataset.theme = id;
      button.append(engine.head(id, size));
      button.addEventListener("click", () => choose(id));
      group.append(button);
      heads.push(button);
    }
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
  const pickerRow = document.querySelector(".home-theme");
  const picker = document.getElementById("home-theme-picker");
  if (pickerRow && picker) {
    fill(picker, 30);
    pickerRow.hidden = false;
  }

  // ── The mascot tile: pick one, see what it does ───────────────────────────
  // What it does (its text in i18n.js), the mood, and what it holds or how it reacts.
  const ACTS = [
    ["actWrite", "working", "write"], ["actRead", "working", "read"], ["actRun", "working", "run"],
    ["actSearch", "working", "search"], ["actWeb", "working", "web"], ["actAgents", "working", "agents"],
    ["actAsk", "approval"], ["actDanger", "danger"], ["actAllow", "idle", "approve"], ["actDeny", "idle", "deny"],
    ["actMusic", "idle", "music"], ["actSleep", "sleeping"],
  ];
  const show = document.querySelector("[data-mascot-show]");
  const acts = [];
  if (show) {
    const stage = document.createElement("div");
    stage.className = "mshow-stage";
    const side = document.createElement("div");
    side.className = "mshow-side";
    const group = document.createElement("div");
    group.className = "mshow-heads";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", "home-theme-label");
    const row = document.createElement("div");
    row.className = "mshow-acts";
    row.setAttribute("role", "group");
    side.append(group, row);
    show.replaceChildren(stage, side);
    show.classList.add("is-live");
    fill(group, 40);
    const star = mount(stage);
    const play = (button) => {
      const [, mood, what] = ACTS[acts.indexOf(button)];
      for (const other of acts) other.setAttribute("aria-pressed", String(other === button));
      star.setMood(mood);
      star.setActivity(mood === "working" ? what : null);
      star.setMusic(what === "music");
      if (what === "approve" || what === "deny") star.emote(what);
    };
    for (const [key] of ACTS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mshow-act";
      button.dataset.key = key;
      button.addEventListener("click", () => play(button));
      acts.push(button);
      row.append(button);
    }
    play(acts[0]);
  }

  function label() {
    for (const button of heads) {
      const name = nameOf(button.dataset.theme);
      button.setAttribute("aria-label", name);
      button.title = name;
    }
    for (const button of acts) button.textContent = site.t(button.dataset.key);
    const greeting = site.lang() === "en" ? `Say hello to the ${nameOf(theme)}` : `${nameOf(theme)} maskotuna selam ver`;
    companion.setAttribute("aria-label", greeting);
    companion.title = greeting;
  }

  function apply(id) {
    theme = id;
    document.documentElement.dataset.mascotTheme = theme;
    for (const button of heads) {
      const on = button.dataset.theme === theme;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    }
    for (const mascot of live) mascot.setTheme(theme);
    label();
  }
  function choose(id) {
    apply(id);
    save(id);
  }

  apply(theme);
  site.onLanguage(label);
  // Back from another page, or from the browser's cache: the last choice holds.
  window.addEventListener("pageshow", () => apply(read()));
})();
