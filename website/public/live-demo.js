// The app's own windows in the pages: the island over a desk, the mascot's
// bubble, and on /demo/ every scene of the island. They are the app's front end,
// built for the web into /island/ (see vite.config.ts); their decisions and data
// are made up there (src/demo.ts, src/talk/main.ts) and nothing leaves the page.
// The page's language, tone and mascot reach them too.

(() => {
  const site = window.NobiSite;
  if (!site) return;
  const root = document.documentElement;

  /**
   * A frame that is made when somebody is near, not with the page. Far from it
   * its place isn't rendered, and with that its own loop rests; it goes on where
   * it was once they are back.
   */
  function live(place, ask, ready) {
    const host = place.querySelector("[data-frame]");
    const frame = document.createElement("iframe");
    frame.dataset.i18nTitle = host.dataset.frame;
    let made = false;
    let is = "";
    const load = (again) => {
      if (!made) return;
      const [page, query] = ask();
      const next = `${site.base}island/${page}?${query && `${query}&`}bg=none&lang=${site.lang()}&theme=${root.dataset.mascot || "owl"}&tone=${site.tone()}`;
      if (next === is && again !== true) return;
      place.classList.remove("is-live");
      // Replaced, not opened: the way back from this page stays one step.
      if (is) frame.contentWindow.location.replace(next);
      else frame.src = next;
      is = next;
    };
    frame.addEventListener("load", () => {
      place.classList.add("is-live");
      ready?.(frame);
    });
    new IntersectionObserver((entries) => {
      // A busy page hears of several at once: the last one is how it is.
      const near = entries.at(-1).isIntersecting;
      host.style.setProperty("content-visibility", near ? "visible" : "hidden");
      if (!near || made) return;
      made = true;
      load();
      frame.title = site.t(host.dataset.frame);
      host.append(frame);
      pan(host);
    }, { rootMargin: "300px" }).observe(place);
    site.onChange(load);
    new MutationObserver(load).observe(root, { attributes: true, attributeFilter: ["data-mascot"] });
    return load;
  }

  /** The island's panel (PANEL_W × PANEL_H in src/island/layout.ts), and where the words on its card begin and end. */
  const PANEL = { width: 760, height: 500 };
  const WORDS = { from: 196, to: 706 };

  /**
   * The island as large as the place allows. Where it doesn't fit it shows the
   * part with its words and its buttons, whole, and the mascot beside it is a
   * swipe away.
   */
  function fit(view, most) {
    const wide = view.clientWidth;
    const whole = wide / PANEL.width;
    const pans = whole < 0.62;
    const scale = pans ? Math.min(0.78, wide / (WORDS.to - WORDS.from)) : Math.min(most, whole);
    view.style.setProperty("--scale", scale.toFixed(4));
    view.classList.toggle("is-pannable", pans);
    pan(view);
  }
  /** Its words into view; there is something to move once the frame is in it. */
  function pan(view) {
    if (!view.classList.contains("is-pannable")) return;
    const scale = Number(view.style.getPropertyValue("--scale"));
    view.scrollLeft = Math.round(((WORDS.from + WORDS.to) / 2) * scale - view.clientWidth / 2);
  }
  function fitting(view, most) {
    let was = 0;
    new ResizeObserver(() => {
      if (view.clientWidth === was) return;
      was = view.clientWidth;
      fit(view, most);
    }).observe(view);
  }

  // ── The island over a desk ────────────────────────────────────────────────
  const screen = document.querySelector("[data-story]");
  if (screen) {
    const load = live(screen, () => ["", "demo=story"]);
    fitting(screen.querySelector(".screen-view"), 1.12);
    document.querySelector("[data-story-again]")?.addEventListener("click", () => load(true));
  }

  // ── The mascot's bubble ───────────────────────────────────────────────────
  const typed = document.querySelector("[data-typed]");
  if (typed) {
    // An example is typed into it as by a hand (src/talk/site-demo.ts); pressed too early, when the bubble is there.
    let bubble = null;
    let first = null;
    const say = (text) => bubble.contentWindow.postMessage({ say: text }, location.origin);
    live(typed, () => ["talk.html", ""], (frame) => {
      bubble = frame;
      if (first) say(first);
      first = null;
    });
    for (const chip of typed.querySelectorAll("[data-say]")) {
      chip.addEventListener("click", () => (bubble ? say(chip.textContent) : (first = chip.textContent)));
    }
  }

  // ── /demo/: every scene ───────────────────────────────────────────────────
  const lab = document.querySelector("[data-lab]");
  if (!lab) return;
  const L = (tr, en) => (site.lang() === "tr" ? tr : en);

  // By group: what the island is asked for, its name, and for a request the
  // level its lamp shows.
  const GROUPS = [
    [["Bir istek geldi", "A request came in"], [
      ["critical", "demo=critical", "critical", "Kritik bir komut", "A critical command"],
      ["delete", "demo=delete", "high", "Klasör silme", "Deleting a folder"],
      ["package", "demo=package", "high", "Yepyeni bir paket", "A brand-new package"],
      ["mcp", "demo=mcp", "high", "Değişen MCP sunucusu", "A changed MCP server"],
      ["write", "demo=write", "medium", "Dosya yazma", "Writing a file"],
      ["low", "demo=low", "low", "Düşük riskli istek", "A low-risk request"],
      ["batch", "demo=batch", "low", "Birkaçına birden cevap", "Several at once"],
    ]],
    [["Kendini dene", "Test yourself"], [
      ["drill", "demo=drill", "", "Fark eder miydin?", "Would you have noticed?"],
    ]],
    [["Claude soruyor", "Claude asks"], [
      ["question", "demo=question", "", "Bir soru", "A question"],
      ["plan", "demo=plan", "", "Bir plan", "A plan"],
    ]],
    [["Oturum ve asistan", "Session and assistant"], [
      ["session", "demo=session", "", "Çalışan bir oturum", "A session at work"],
      ["assistant", "demo=assistant&lib=1&text=", "", "Asistan", "The assistant"],
    ]],
    [["Bekleyen yokken", "Nothing waiting"], [
      ["media", "demo=overview&media=art&page=media", "", "Müzik", "Music"],
      ["day", "demo=overview&media=art&page=day", "", "Günün", "Your day"],
      ["focus", "demo=overview&media=art&page=focus", "", "Odak sayacı", "Focus timer"],
      ["weather", "demo=overview&media=art&weather=3&times&page=weather", "", "Hava durumu", "Weather"],
      ["system", "demo=overview&media=art&page=system&slow=program", "", "Sistem", "System"],
      ["shelf", "demo=shelf", "", "Raf", "The shelf"],
      ["compact", "demo=compact", "", "Küçülmüş ada", "The island folded"],
    ]],
    [["Hepsi", "All of it"], [["tour", "demo=tour", "", "Sırayla göster", "Show me in turn"]]],
  ];

  const list = lab.querySelector("[data-lab-scenes]");
  const view = lab.querySelector(".desk-view");
  let scene = "critical";
  const queryOf = (id) => GROUPS.flatMap(([, scenes]) => scenes).find(([name]) => name === id)[1];
  const load = live(lab.querySelector("[data-desk]"), () => ["", queryOf(scene)]);

  function mark() {
    for (const button of list.querySelectorAll(".lab-scene")) button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
  }
  function build() {
    list.replaceChildren(...GROUPS.flatMap(([title, scenes]) => {
      const group = document.createElement("p");
      group.className = "lab-group";
      group.textContent = L(...title);
      return [group, ...scenes.map(([id, , level, tr, en]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lab-scene";
        button.dataset.scene = id;
        button.dataset.level = level;
        const lamp = document.createElement("span");
        lamp.className = "lamp";
        lamp.setAttribute("aria-hidden", "true");
        button.append(lamp, L(tr, en));
        button.addEventListener("click", () => {
          scene = id;
          mark();
          // In a row that scrolls sideways (phones) the next one comes into view.
          if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: button.offsetLeft - list.offsetLeft - 60, behavior: "smooth" });
          fit(view, 1.12);
          load();
        });
        return button;
      })];
    }));
    mark();
  }

  fitting(view, 1.12);
  build();
  site.onChange(build);
})();
