// For the CI job alone (trial.rs): stands in every frame of the window before anything else runs in it, and notes what a
// player gives its <video> and what becomes of that. A site only says "An error occurred during playback."; the element
// knows which one. Whatever is asked here is asked as before, and answered as before. A frame tells the page around it by
// a message, as the players do, and the page keeps it (`nobiSpied`, which trial.rs reads).
(() => {
  "use strict";
  const MOST = 150;
  if (window === window.top) {
    const all = window.nobiSpied = [];
    // Before anybody else, and for nobody else: the site's own script listens here as well.
    window.addEventListener("message", (event) => {
      if (typeof event.data?.nobiSpies !== "string") return;
      event.stopImmediatePropagation();
      if (all.length < MOST) all.push(event.data.nobiSpies);
    }, true);
    return;
  }

  const told = new Map();
  /** Each thing once, and of each `kind` no more than `most`. */
  function tell(kind, what, most = 6) {
    const before = told.get(kind) ?? new Set();
    if (before.has(what) || before.size >= most) return;
    told.set(kind, before.add(what));
    window.top.postMessage({ nobiSpies: `${(performance.now() / 1000).toFixed(1)} s  ${kind}${what && `: ${what}`}`.slice(0, 300) }, "*");
  }
  /** Where something is, without what is only meant for the one who asks. */
  const where = (address) => {
    try {
      const { protocol, host, pathname } = new URL(address, location.href);
      return protocol === "blob:" ? "pieces" : `${host}${pathname.length > 60 ? `${pathname.slice(0, 24)}...${pathname.slice(-30)}` : pathname}`;
    } catch {
      return "nothing";
    }
  };
  const round = (n) => Math.round(n * 10) / 10;

  function about(video) {
    const { buffered, error, videoWidth, videoHeight } = video;
    const has = Array.from({ length: buffered.length }, (_, i) => `${round(buffered.start(i))}-${round(buffered.end(i))}`);
    return [
      `at ${round(video.currentTime)}`, `ready ${video.readyState}`, `network ${video.networkState}`, `has ${has.join(" ") || "nothing"}`,
      videoWidth && `${videoWidth}x${videoHeight}`, `${video.getVideoPlaybackQuality?.().totalVideoFrames ?? "?"} pictures`,
      video.paused && "paused", video.muted && "muted", error && `ERROR ${error.code} ${error.message}`,
      video.srcObject ? `fed by a ${video.srcObject.constructor.name}` : `from ${where(video.currentSrc)}`,
    ].filter(Boolean).join(", ");
  }

  const all = new Set();
  function watch(video) {
    if (!(video instanceof HTMLMediaElement) || all.has(video)) return;
    all.add(video);
    for (const event of ["loadstart", "loadedmetadata", "canplay", "play", "playing", "waiting", "stalled", "emptied", "abort", "error", "pause", "ended", "encrypted"]) {
      video.addEventListener(event, () => tell(`<${video.localName}> ${event}`, about(video), 4));
    }
  }
  // Media events don't rise, but they do come down, past the window; only not to one in a shadow tree, which is met
  // when it is told something.
  for (const event of ["loadstart", "play", "error"]) window.addEventListener(event, ({ target }) => watch(target), true);
  setInterval(() => {
    document.querySelectorAll("video, audio").forEach(watch);
    for (const video of all) tell(`<${video.localName}> now`, about(video), 8);
    const words = document.body?.innerText.replace(/\s+/g, " ").trim().slice(0, 200);
    if (words) tell("on it stands", words, 4);
    // Vimeo's page has a list of what it can hand over, and of the keys to it; only their names are of interest.
    const { files, drm } = window.playerConfig?.request ?? {};
    if (files) tell("the site offers", `${Object.keys(files).join(", ")}, ${drm ? `protected (${Object.keys(drm.cdms ?? drm).join(", ")})` : "not protected"}`);
  }, 4_000);

  /** Has `owner[name]` do what it does, and hears what it was asked and what came of it. */
  function overhear(owner, name, hear) {
    const real = owner?.[name];
    if (typeof real !== "function") return;
    owner[name] = function (...asked) {
      try {
        const came = real.apply(this, asked);
        hear(asked, came, this);
        return came;
      } catch (err) {
        hear(asked, err, this);
        throw err;
      }
    };
  }
  // Safari's managed kind of it has what the other has, and some of its own.
  for (const source of [window.MediaSource, window.ManagedMediaSource]) {
    const own = (owner, name, hear) => { if (owner && Object.hasOwn(owner, name)) overhear(owner, name, hear); };
    own(source, "isTypeSupported", ([type], is, it) => tell(`asks ${it?.name} for`, `${type}: ${is === true}`, 24));
    own(source?.prototype, "endOfStream", ([why]) => { if (why) tell("gives up", why); });
    own(source?.prototype, "addSourceBuffer", ([type], buffer, it) => {
      tell(`gives a ${it?.constructor.name}`, `${type}${buffer instanceof Error ? `: ${buffer.name} ${buffer.message}` : ""}`);
      buffer.addEventListener?.("error", () => tell("a piece can't be taken in", type));
    });
  }
  overhear(window.SourceBuffer?.prototype, "appendBuffer", (_, came) => {
    if (came instanceof Error) tell("a piece is refused", `${came.name} ${came.message}`);
  });
  overhear(window.SourceBuffer?.prototype, "changeType", ([type]) => tell("changes to", type));
  const element = window.HTMLMediaElement.prototype;
  overhear(element, "canPlayType", ([type], says) => tell("asks a <video> for", `${type}: ${says || "no"}`, 24));
  overhear(element, "load", (_, came, video) => watch(video));
  for (const name of ["src", "srcObject"]) {
    const was = Object.getOwnPropertyDescriptor(element, name);
    if (!was?.set) continue;
    Object.defineProperty(element, name, {
      ...was,
      set(what) {
        watch(this);
        tell(`${name} becomes`, typeof what === "string" ? where(what) : what?.constructor.name ?? "nothing");
        was.set.call(this, what);
      },
    });
  }
  overhear(element, "play", (_, came, video) => {
    watch(video);
    came?.catch?.((err) => tell("play() is refused", `${err.name} ${err.message}`));
  });
  overhear(window.navigator.mediaCapabilities, "decodingInfo", ([how], came) => {
    const type = [how?.type, how?.video?.contentType, how?.audio?.contentType, how?.keySystemConfiguration?.keySystem].filter(Boolean).join(" ");
    came?.then?.((is) => tell("asks what is decoded", `${type}: ${is.supported}`, 24), (err) => tell("asks what is decoded", `${type}: ${err.name}`, 24));
  });

  if (!window.navigator.requestMediaKeySystemAccess) tell("the web view", "has no keys to protected videos");
  overhear(window.navigator, "requestMediaKeySystemAccess", ([system], came) => {
    came?.then?.(() => tell("asks for the key of", `${system}: yes`, 12), (err) => tell("asks for the key of", `${system}: ${err.name}`, 12));
  });

  // What the network refuses, and what the player's own script stumbles over.
  overhear(window, "fetch", ([of], came) => {
    const address = where(of?.url ?? of);
    came?.then?.((answer) => { if (answer.status >= 400) tell("the network", `${address}: ${answer.status}`, 12); }, (err) => tell("the network", `${address}: ${err.name} ${err.message}`, 12));
  });
  overhear(window.XMLHttpRequest?.prototype, "open", ([, address], _, it) => {
    it.addEventListener("loadend", () => { if (it.status >= 400 || it.status === 0) tell("the network", `${where(address)}: ${it.status || "no answer"}`, 12); });
  });
  window.addEventListener("error", (event) => { if (event.message) tell("its script", event.message); });
  window.addEventListener("unhandledrejection", ({ reason }) => tell("its script", `${reason?.name ?? ""} ${reason?.message ?? reason}`));
  document.addEventListener("visibilitychange", () => tell("the page is", document.visibilityState));
  tell("a frame of", `${where(location.href)}, ${document.visibilityState}, ${["MediaSource", "ManagedMediaSource"].filter((it) => window[it]).join(" and ") || "no MediaSource"}`);
})();
