// The site's mascot: the one that holds the lantern, the one in the corner, the
// one on the stage that shows what it does and the one asleep at the end. All
// are the chosen mascot, whose colour is also the site's light. The app's own
// engine draws, moves and voices them (website/mascot-engine.ts); without it the
// pages keep their still pictures and the pickers never appear.

(() => {
  const engine = window.NobiEngine;
  const site = window.NobiSite;
  if (!engine || !site) return;
  const root = document.documentElement;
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

  let theme = read();
  /** Every live mascot on the page. */
  const live = [];
  function mount(host) {
    const mascot = engine.mount(host, theme);
    live.push(mascot);
    return mascot;
  }

  // ── Holding the lantern ───────────────────────────────────────────────────
  const lantern = document.querySelector("[data-lantern]");
  const holderHost = lantern?.querySelector("[data-lantern-mascot]");
  const holder = holderHost && mount(holderHost);
  if (holder && holderHost.dataset.mood) {
    holder.setMood(holderHost.dataset.mood);
    lantern.classList.toggle("is-out", holderHost.dataset.mood === "sleeping");
  }

  // ── In the corner ─────────────────────────────────────────────────────────
  const companion = document.querySelector(".companion");
  if (companion) {
    const perch = document.createElement("span");
    perch.className = "home-mascot";
    companion.append(perch);
    const friend = mount(perch);
    site.showCompanion();
    companion.addEventListener("click", () => {
      engine.say(theme, "poke");
      friend.wave();
      friend.emote("happy");
    });
  }

  // ── Asleep at the end, until somebody comes near ──────────────────────────
  const closing = document.querySelector(".closing");
  const bed = closing?.querySelector("[data-closing-mascot]");
  if (bed) {
    const sleeper = mount(bed);
    sleeper.setMood("sleeping");
    const wake = (up) => {
      closing.classList.toggle("is-awake", up);
      sleeper.setMood(up ? "idle" : "sleeping");
      if (up) sleeper.wave();
    };
    closing.addEventListener("pointerenter", () => wake(true));
    closing.addEventListener("pointerleave", () => wake(false));
    closing.addEventListener("focusin", () => wake(true));
    closing.addEventListener("focusout", () => wake(false));
  }

  // ── Pickers: radio groups of heads, arrow keys move the choice ────────────
  /** Every head on the page that chooses a mascot. */
  const heads = [];
  function fill(group, size) {
    for (const id of ids) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "head-choice";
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
  for (const row of document.querySelectorAll("[data-holder]")) {
    fill(row.querySelector("[data-heads]"), 48);
    row.hidden = false;
  }

  // ── The stage: pick one, see and hear what it does ────────────────────────
  // What it does (its text in i18n.js), the mood, and what it holds or how it reacts.
  const ACTS = [
    ["actWrite", "working", "write"], ["actRead", "working", "read"], ["actRun", "working", "run"],
    ["actSearch", "working", "search"], ["actWeb", "working", "web"], ["actAgents", "working", "agents"],
    ["actAsk", "approval"], ["actDanger", "danger"], ["actAllow", "idle", "approve"], ["actDeny", "idle", "deny"],
    ["actMusic", "idle", "music"], ["actTrick", "idle", "trick"], ["actSleep", "sleeping"],
  ];
  /** What it says in each mood; said only when the visitor asks to hear it. */
  const CUE = { approval: "approval", danger: "danger", idle: "poke", working: "finish", sleeping: "poke" };
  const show = document.querySelector("[data-mascot-show]");
  const acts = [];
  let hear = null;
  if (show) {
    const stage = document.createElement("div");
    stage.className = "show-stage";
    const place = document.createElement("div");
    place.className = "show-mascot";
    stage.append(place);
    const side = document.createElement("div");
    const group = document.createElement("div");
    group.className = "heads";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", "holder-title");
    const row = document.createElement("div");
    row.className = "chips";
    row.setAttribute("role", "group");
    hear = document.createElement("button");
    hear.type = "button";
    hear.className = "button";
    side.append(group, row, hear);
    show.replaceChildren(stage, side);
    show.classList.add("is-live");
    fill(group, 56);
    const star = mount(place);
    let mood = "working";
    const play = (button) => {
      const [, next, what] = ACTS[acts.indexOf(button)];
      mood = next;
      for (const other of acts) other.setAttribute("aria-pressed", String(other === button));
      star.setMood(mood);
      star.setActivity(mood === "working" ? what : null);
      star.setMusic(what === "music");
      if (what === "approve" || what === "deny") star.emote(what);
      if (what === "trick") star.trick();
    };
    for (const [key] of ACTS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.dataset.key = key;
      button.addEventListener("click", () => play(button));
      acts.push(button);
      row.append(button);
    }
    hear.addEventListener("click", () => {
      engine.say(theme, CUE[mood]);
      if (mood !== "sleeping") star.wave();
    });
    play(acts[0]);
  }

  // ── The choice, everywhere ────────────────────────────────────────────────
  /** The light and what it fills are the mascot's, by day and by night. */
  function dress() {
    const palette = engine.dress(theme, site.tone());
    for (const [name, value] of Object.entries(palette)) root.style.setProperty(name, value);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette["--bg"]);
  }
  function label() {
    for (const button of heads) {
      const name = nameOf(button.dataset.theme);
      button.setAttribute("aria-label", name);
      button.title = name;
    }
    for (const button of acts) button.textContent = site.t(button.dataset.key);
    if (hear) hear.textContent = site.t("actVoice");
    companion?.setAttribute("aria-label", `${nameOf(theme)}: ${site.t("companionHint")}`);
  }
  function apply(id) {
    theme = id;
    root.dataset.mascot = theme;
    for (const button of heads) {
      const on = button.dataset.theme === theme;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    }
    for (const mascot of live) mascot.setTheme(theme);
    dress();
    label();
  }
  function choose(id) {
    apply(id);
    try { localStorage.setItem(KEY, id); } catch { /* storage is optional */ }
    holder?.emote("happy");
  }

  apply(theme);
  site.onChange(() => {
    dress();
    label();
  });
  // Back from another page, or from the browser's cache: the last choice holds.
  addEventListener("pageshow", (event) => { if (event.persisted) apply(read()); });
})();
