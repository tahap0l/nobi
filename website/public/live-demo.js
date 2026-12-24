// The live demo: the app's real island, built for the web into /island/ (see
// vite.config.ts), shown in a frame over a desk. The visitor picks a situation;
// the page's language, tone and mascot reach the island too. Nothing leaves the
// page: the island's decisions and data are simulated by its demo mode
// (src/demo.ts).

(() => {
  const site = window.NobiSite;
  const lab = document.querySelector("[data-lab]");
  if (!site || !lab) return;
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
  /** The island panel (PANEL_W × PANEL_H in src/island/layout.ts). */
  const PANEL = { width: 760, height: 500 };
  /** Below this it is not shrunk further: it pans sideways instead. */
  const PAN_SCALE = 0.72;
  /** Where the island's words start; left of it is the mascot (island px). */
  const CONTENT_X = 178;

  const list = lab.querySelector("[data-lab-scenes]");
  const desk = lab.querySelector("[data-desk]");
  const view = desk.querySelector(".desk-view");
  const frame = desk.querySelector("iframe");
  let scene = "critical";
  let scale = 1;
  let shown = false;

  const queryOf = (id) => GROUPS.flatMap(([, scenes]) => scenes).find(([name]) => name === id)[1];
  const mascot = () => document.documentElement.dataset.mascot || "owl";

  /** On a phone, start where the card's words begin; the mascot is a swipe to the right. */
  const align = () => { view.scrollLeft = desk.classList.contains("is-pannable") ? Math.round(CONTENT_X * scale) - 12 : 0; };

  function load() {
    if (!shown) return;
    const src = `${site.base}island/?${queryOf(scene)}&bg=none&lang=${site.lang()}&theme=${mascot()}&tone=${site.tone()}`;
    if (frame.getAttribute("src") === src) return;
    desk.classList.remove("is-live");
    frame.src = src;
    align();
  }
  frame.addEventListener("load", () => { if (frame.getAttribute("src")) desk.classList.add("is-live"); });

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
          load();
        });
        return button;
      })];
    }));
    mark();
  }

  new ResizeObserver(() => {
    const width = desk.clientWidth;
    const fits = Math.min(1.12, width / PANEL.width);
    scale = Math.max(PAN_SCALE, fits);
    desk.style.setProperty("--scale", scale.toFixed(4));
    const pans = fits < PAN_SCALE;
    if (pans !== desk.classList.contains("is-pannable")) {
      desk.classList.toggle("is-pannable", pans);
      align();
    }
  }).observe(desk);

  // The island comes when the section is near, not with the page. Off screen its
  // own loop rests: the browser holds a frame's animation frames back.
  new IntersectionObserver(([entry], io) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    shown = true;
    load();
  }, { rootMargin: "300px" }).observe(desk);

  build();
  site.onChange(() => {
    build();
    load();
  });
  new MutationObserver(load).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mascot"] });
})();
