"use strict";
// What the window to watch in does (page.html). Rust fills in which video it is and what it says in the user's language.
//
// The only way out of this page is its title: how the video stands, or what was pressed, as JSON (`say`). The
// only way in is `nobi`, whose calls Rust makes. The site's own script runs beside this one, and can do no more
// than that either.

function cinema(what, words) {
  const $ = (id) => document.getElementById(id);
  /** The site's player: how it stands (`now`), and what it can be told. */
  let player = null;
  let failed = "";
  /** It has been there for `LATE_MS` and hasn't begun; it has begun once. */
  let [late, begun] = [false, false];
  let said = "";
  let presses = 0;
  /** Only the CI job wishes for anything (trial.rs). */
  const { muted } = what.trial ?? {};

  /** States go by YouTube's numbers: -1 not begun, 0 over, 1 plays, 2 stands, 3 waits for more, 5 ready. */
  function say(press) {
    const now = player ? { ...player.now() } : { state: -1 };
    if (now.state === 1) begun = true;
    if (late && !begun && now.state !== 2) now.state = 5;
    const text = JSON.stringify({ ...now, ...(failed && { error: failed }), ...(press && { press, n: ++presses }) });
    if (text === said) return;
    document.title = said = text;
    const name = now.name || words.site;
    if ($("name").firstChild?.textContent === name) return;
    const by = document.createElement("i");
    by.textContent = now.name && now.by ? ` · ${now.by}` : "";
    $("name").replaceChildren(name, by);
  }

  /** The site's player is there. It may play or not: whatever it shows stays in sight, and is all there is to press. */
  function there(it) {
    player = it;
    window.setTimeout(() => { late = true; if (player) say(); }, LATE_MS);
  }

  /** It doesn't play here. `why`: the site's own word for it; "codec" and "net" are ours. `more`: what else it says. */
  function fail(why, more) {
    failed = String(why).slice(0, 40);
    player = null;
    // The trial (trial.rs) wants to see what the site itself shows, and to read the rest.
    if (what.trial) {
      window.nobi.more ??= more;
      return say();
    }
    $("box").replaceChildren();
    $("box").hidden = true;
    $("sorry").hidden = false;
    // Where no package helps, there is none to name.
    const lacks = failed === "codec" && words.package;
    $("why").textContent = (failed === "codec" && !lacks ? "" : words[failed]) || words.not;
    $("lacks").hidden = !lacks;
    $("lacks").textContent = lacks || "";
    $("again").hidden = failed === "codec";
    say();
  }

  function script(address, then = () => {}) {
    const el = document.createElement("script");
    el.src = address;
    el.onload = then;
    el.onerror = () => fail("net");
    document.head.append(el);
  }

  /** So long a player that is there may take before it plays, and to find another way after an error of its own. */
  const [LATE_MS, HURT_MS] = [12_000, 5_000];
  const round = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : 0);

  const SITES = {
    youtube() {
      window.onYouTubeIframeAPIReady = () => {
        const p = new YT.Player("player", {
          host: what.host, width: "100%", height: "100%", videoId: what.id || undefined,
          // `fs`: the window is what there is; it can be pulled as large as one likes.
          playerVars: {
            autoplay: 1, playsinline: 1, rel: 0, fs: 0, hl: words.lang, origin: location.origin,
            ...(what.at && { start: what.at }), ...(what.list && { listType: "playlist", list: what.list }), ...(muted && { mute: 1 }),
          },
          events: { onReady: ready, onStateChange: () => say(), onPlaybackRateChange: () => say(), onError: (e) => fail(e.data, p.getVideoData?.()) },
        });
        function ready() {
          there({
            now() {
              const { title = "", author = "", isLive = false } = p.getVideoData?.() ?? {};
              const [all, at] = [p.getPlaylist?.()?.length ?? 0, p.getPlaylistIndex?.() ?? -1];
              return {
                state: p.getPlayerState(), at: round(p.getCurrentTime()), long: isLive ? 0 : round(p.getDuration()),
                rate: p.getPlaybackRate(), rates: !isLive, next: at >= 0 && at < all - 1, previous: at > 0, name: title, by: author,
              };
            },
            play: () => p.playVideo(),
            pause: () => p.pauseVideo(),
            to: (s) => p.seekTo(s, true),
            rate: (r) => p.setPlaybackRate(r),
            next: () => p.nextVideo(),
            previous: () => p.previousVideo(),
            loud: () => p.getVolume() / 100,
            louder: (v) => p.setVolume(v * 100),
          });
          say();
        }
      };
      script(what.script);
    },

    // Its player and the page around it talk by messages; no script of theirs is needed here.
    vimeo() {
      const now = { state: -1, at: 0, long: 0, rate: 1, rates: false, name: "", by: "" };
      let loud = 1;
      const frame = document.createElement("iframe");
      const how = new URLSearchParams({ autoplay: "1", playsinline: "1", dnt: "1", ...(what.key && { h: what.key }), ...(muted && { muted: "1" }) });
      frame.src = `${what.host}/video/${what.id}?${how}${what.at ? `#t=${what.at}s` : ""}`;
      frame.allow = "autoplay; encrypted-media";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      const from = new URL(what.host).origin;
      const tell = (method, value) => frame.contentWindow?.postMessage(value === undefined ? { method } : { method, value }, from);
      // That it waits for more says nothing of whether it is on, and "play" only that it is asked to be.
      let [on, waits] = [false, false];
      const stands = (is) => { ({ on, waits } = { on, waits, ...is }); now.state = on ? (waits ? 3 : 1) : now.state; };
      const HEARD = {
        ready() {
          for (const event of ["play", "playing", "pause", "ended", "bufferstart", "bufferend", "timeupdate", "seeked", "playbackratechange"]) tell("addEventListener", event);
          for (const ask of ["getVideoTitle", "getDuration", "getPlaybackRate", "getVolume"]) tell(ask);
          there({
            now: () => now,
            play: () => tell("play"),
            pause: () => tell("pause"),
            to: (s) => tell("setCurrentTime", s),
            rate: (r) => tell("setPlaybackRate", r),
            loud: () => loud,
            louder: (v) => { loud = v; tell("setVolume", v); },
          });
        },
        play: () => stands({ on: true, waits: true }), playing: () => stands({ on: true, waits: false }),
        bufferstart: () => stands({ waits: true }), bufferend: () => stands({ waits: false }),
        pause: () => { stands({ on: false }); now.state = 2; },
        ended: () => { stands({ on: false }); now.state = 0; },
        timeupdate(d) {
          const moves = on && waits && d.seconds > now.at;
          [now.at, now.long] = [round(d.seconds), round(d.duration)];
          if (!moves) return "quietly";
          stands({ waits: false });
        },
        seeked: (d) => { now.at = round(d.seconds); },
        playbackratechange: (d) => { now.rate = d.playbackRate; },
        getVideoTitle: (v) => { now.name = String(v ?? ""); },
        getDuration: (v) => { now.long = round(v); },
        // Whether it may be changed is up to who put the video there; whoever says how fast it is has the button.
        getPlaybackRate: (v) => { [now.rate, now.rates] = [Number(v) || 1, true]; },
        getVolume: (v) => { loud = Number(v); },
        error(d) {
          if (what.trial) window.nobi.more = [window.nobi.more ?? [], d].flat();
          if (/^(Privacy|Password|NotFound|Unplayable)/.test(d.name)) fail(d.name);
          if (d.name === "PlaybackError") hurt(d.name);
        },
        // It is protected against copying, and the web view has no key to it: its player would wait for ever.
        drminitfailed: () => hurt("drm"),
      };
      const hurt = (why) => window.setTimeout(() => { if (player && !begun) fail(why); }, HURT_MS);
      window.addEventListener("message", (event) => {
        if (event.source !== frame.contentWindow || event.origin !== from || failed) return;
        let told = event.data;
        try {
          if (typeof told === "string") told = JSON.parse(told);
        } catch {
          return;
        }
        const what = told?.event ?? told?.method;
        if (!Object.hasOwn(HEARD, what)) return;
        // Four times a second is too often to pass on.
        if (HEARD[what](told.event ? told.data ?? {} : told.value) !== "quietly") say();
      });
      $("player").replaceWith(frame);
    },

    twitch() {
      script(what.script, () => {
        const { Player } = window.Twitch;
        const p = new Player("player", {
          width: "100%", height: "100%", autoplay: true, ...(muted && { muted }), parent: [location.hostname],
          ...(what.channel ? { channel: what.id } : { video: what.id, time: clock(what.at) }),
        });
        let state = -1;
        for (const [event, n] of [["PLAY", 3], ["PLAYING", 1], ["PAUSE", 2], ["PLAYBACK_BLOCKED", 2], ["ENDED", 0], ["OFFLINE", 0]]) {
          p.addEventListener(Player[event], () => { state = n; say(); });
        }
        p.addEventListener(Player.READY, () => {
          there({
            now: () => ({
              state, at: what.channel ? 0 : round(p.getCurrentTime()), long: what.channel ? 0 : round(p.getDuration()),
              rate: 1, rates: false, name: what.channel ? what.id : "", by: "",
            }),
            play: () => p.play(),
            pause: () => p.pause(),
            to: (s) => p.seek(s),
            loud: () => p.getVolume(),
            louder: (v) => p.setVolume(v),
          });
          say();
        });
      });
    },
  };
  /** As Twitch writes a time: 1h2m3s. */
  const clock = (s = 0) => `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m${s % 60}s`;

  // ── What Rust tells it ──
  /** How loud it was before Nobi listened. */
  let before = null;
  window.nobi = {
    play: () => player?.play(),
    pause: () => player?.pause(),
    to: (s) => { player?.to(s); if (player) say(); },
    rate: (r) => player?.rate?.(r),
    next: () => player?.next?.(),
    previous: () => player?.previous?.(),
    /** So many times as loud as it is, and with 1 as loud as it was, unless somebody has touched it since. */
    hush(share) {
      if (!player) return;
      const is = player.loud();
      if (share < 1 && before === null) {
        before = { was: is, is: is * share };
        player.louder(before.is);
      } else if (share >= 1 && before !== null) {
        if (Math.abs(is - before.is) < 0.03) player.louder(before.was);
        before = null;
      }
    },
  };

  // ── What is pressed ──
  // Not `pointerdown`: once the system has moved the window it has kept the button's release to itself, and a
  // web view that takes the button to be down still tells of no other.
  $("strip").addEventListener("mousedown", (event) => {
    if (event.button === 0 && !event.target.closest("button")) say("drag");
  });
  $("strip").addEventListener("contextmenu", (event) => event.preventDefault());
  for (const [id, press, name] of [["out", "out", words.out], ["site", "out", words.out], ["end", "end", words.end], ["again", "again", words.again]]) {
    $(id).addEventListener("click", () => say(press));
    if (id === "out" || id === "end") $(id).title = name;
    else $(id).textContent = name;
    $(id).setAttribute("aria-label", name);
  }

  // A player that isn't on the screen doesn't play (YouTube's rule, and a good one).
  document.addEventListener("visibilitychange", () => { if (document.hidden) player?.pause(); });

  /**
   * On Linux there is what is installed, and WebKitGTK alone brings along neither AAC nor H.264. Every site hands its
   * videos over in pieces (MediaSource): that takes a parser more for H.264 and for Opus. One of its kinds of
   * sound a site needs, and one of its kinds of picture.
   */
  const KINDS = {
    aac: 'audio/mp4; codecs="mp4a.40.2"', opus: 'audio/webm; codecs="opus"',
    h264: 'video/mp4; codecs="avc1.4d401f"', vp9: 'video/webm; codecs="vp9"', av1: 'video/mp4; codecs="av01.0.05M.08"',
  };
  const NEEDS = { youtube: [["aac", "opus"], ["h264", "vp9", "av1"]], vimeo: [["aac"], ["h264"]], twitch: [["aac"], ["h264"]] };
  const takes = (kind) => !!window.MediaSource?.isTypeSupported(KINDS[kind]);
  const can = () => NEEDS[what.site].every((kinds) => kinds.some(takes));
  if (what.trial) window.nobi.takes = () => Object.keys(KINDS).filter(takes);
  say();
  if (words.package !== null && !can()) return fail("codec");
  SITES[what.site]();
  window.setTimeout(() => { if (!player && !failed) fail(navigator.onLine ? "late" : "net"); }, 25_000);
  // Where it is moves on by itself; this is for whoever drags its own bar.
  window.setInterval(() => { if (player) say(); }, 5_000);
}
