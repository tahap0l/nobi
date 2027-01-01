// What leaves for whoever answers in the mascot's bubble, as somebody sees it who sits between the page and Rust: with
// a password in what was pasted, with another file on the line than the one that was asked about, with one question on
// top of another, and with somebody else's account.
//
//   npm run check:talk            # all of it, in half a minute
//   npm run check:talk -- account # only what has that word in its name
//
// And what a line does by itself: what it takes off the agenda or the timers goes only when its own button is pressed,
// a time that can't be keeps the line as it was typed, and what isn't understood goes to nobody who wasn't agreed to.
//
// Starts a dev server and a browser without a window of its own (browser.mjs; NOBI_EDGE names another browser). The page
// is the app's own; Rust is pretended (IN_PLACE_OF_RUST), and everything it is asked is written down.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import { NO_BROWSER, findBrowser, sleep, visit, withPage } from "./browser.mjs";

const root = resolve(import.meta.dirname, "..");

const IN_PLACE_OF_RUST = `(() => {
  const heard = new Map(), calls = new Map(), asked = [], looks = [], told = [], opened = [], gone = [], hushed = [], misread = [], sent = [];
  let refuses = "";
  let next = 1, signedIn = true, looksNow = true, pictures = 0, mind = { who: "chatgpt", name: "ChatGPT", agreed: true, stays: "" };
  // The agenda and the timers, as Rust keeps them.
  let notes = [], running = [];
  const dayIn = (days) => {
    const d = new Date(Date.now() + days * 86400000), pad = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  };
  const files = { 1: "ROW-A, the first file", 2: "ROW-B, the second file" };
  const emit = (event, payload) => (heard.get(event) ?? []).forEach((id) => calls.get(id)({ event, id: 0, payload }));
  const answers = {
    boot: () => ({ settings: { language: "en" }, systemLang: "en", platform: "windows" }),
    mind_who: () => ({ ...mind }),
    mind_ready: () => [...(signedIn ? [{ who: "chatgpt", name: "ChatGPT", stays: "" }] : []), { who: "ollama", name: "Ollama", stays: "here" }],
    chatgpt_sign_in: () => new Promise(() => {}),
    mind_choose: ({ who }) => void (mind = { who, name: who === "ollama" ? "Ollama" : "ChatGPT", agreed: true, stays: who === "ollama" ? "here" : "" }),
    chatgpt_account: () => ({ on: true, email: "ada@example.com", signing: false }),
    given_masked: ({ text }) => {
      const kept = [], without = text.replace(/(Password: )(\\S+)/g, (_, before, secret) => before + "{{key-" + kept.push(secret) + "}}");
      return kept.length ? { text: without, kept } : null;
    },
    given_text: ({ id }) => ({ text: files[id], cut: false }),
    mind_ask: ({ id, text, how }) => void asked.push({ id, text, web: how.web, who: how.who }),
    mind_stop: ({ id }) => void setTimeout(() => emit("mind", { id, text: "", state: "stopped", help: "", sources: [] }), 60),
    open_site: ({ url }) => (opened.push(url), true),
    agenda_list: () => notes,
    agenda_put: ({ item }) => (notes = [...notes.filter((note) => note.id !== item.id), item]),
    agenda_delete: ({ id }) => (gone.push(id), (notes = notes.filter((note) => note.id !== id))),
    timers: () => running,
    timer_set: ({ text, ms }) => (running = [...running, { id: "set" + next++, text, at: Date.now() + ms, length: ms }]),
    timer_stop: ({ id }) => (gone.push(id), (running = running.filter((timer) => timer.id !== id))),
    misread_add: (it) => void misread.push(it),
    set_dnd: ({ on, long }) => void hushed.push(on ? long : "off"),
    look_now: ({ display }) => (looks.push(display ?? null), looksNow),
    look_picture: async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 300 });
      canvas.getContext("2d").fillRect(100, 100, 50, 50);
      return new Promise((done) => canvas.toBlob((blob) => done(blob.arrayBuffer())));
    },
    launch_place: ({ folder }) => (folder.endsWith("notes") ? null : { home: folder, from: "main", changes: 0, settings: [".env"], left: [] }),
    launch_note: ({ wish }) => {
      sent.push(wish);
      if (refuses) throw refuses;
      return { tree: wish.tree ? "login-test" : null };
    },
    live_open: () => ({ id: 1, way: "key" }),
    live_call: () => "an answer",
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "talk" }, currentWebview: { label: "talk", windowLabel: "talk" } },
    transformCallback: (then) => (calls.set(next, then), next++),
    unregisterCallback() {},
    async invoke(cmd, args = {}) {
      if (cmd === "plugin:event|listen") return heard.set(args.event, [...(heard.get(args.event) ?? []), args.handler]), next++;
      return answers[cmd]?.(args) ?? null;
    },
  };
  // OpenAI's end of the line in a talk out loud.
  let line;
  navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  window.RTCPeerConnection = class extends EventTarget {
    iceGatheringState = "complete";
    localDescription = { sdp: "an offer" };
    createDataChannel = () => (line = Object.assign(new EventTarget(), { readyState: "open", send: (message) => void told.push(message) }));
    addTrack = () => ({ replaceTrack: async () => {} });
    createOffer = async () => ({});
    setLocalDescription = async () => {};
    setRemoteDescription = async () => void ((this.connectionState = "connected"), this.dispatchEvent(new Event("connectionstatechange")));
    close() {}
  };
  const over = (message) => line.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
  window.rust = {
    emit, asked, looks, told, opened, gone, hushed, misread, sent,
    /** Whom a line can send it off for, and where; and that no terminal opens. */
    agents: (...names) => emit("chat-facts", JSON.stringify({ sends: {
      agents: names.map((name) => ({ id: name.split(" ")[0].toLowerCase(), name })), last: "claude",
      places: ["shop-web", "blog", "notes"].map((name) => ({ folder: "/w/" + name, name })), habits: [["/w/blog", { here: true }], ["/w/shop-web", { along: [".env"] }]],
    } })),
    refuses: (why) => void (refuses = why),
    picked: () => [...document.querySelectorAll(".pick.on")].map((el) => el.innerText.trim()),
    note: (id, text, days, time) => ((notes = [...notes, { id, text, date: dayIn(days), time, done: false }]), emit("agenda-changed", notes)),
    timer: (id, text, minutes, left) => ((running = [...running, { id, text, at: Date.now() + left * 60000, length: minutes * 60000 }]), emit("timers-changed", running)),
    kept: () => notes.map((note) => note.id).join(),
    runs: () => running.map((timer) => Math.round(timer.length / 60000) + " " + timer.text).join(),
    offers: () => [...document.querySelectorAll(".offer .what")].map((el) => el.innerText),
    /** What the mascot has said itself, turn by turn. */
    said: () => [...document.querySelectorAll(".turn.small .answers, .turn.small .answer")].map((el) => el.innerText),
    marked: () => {
      const box = document.querySelector("textarea");
      return box.value.slice(box.selectionStart, box.selectionEnd);
    },
    signedOut: () => void (signedIn = false),
    mind: (who, agreed = true, stays = who === "ollama" ? "here" : "") => ((mind = { who, name: who, agreed, stays }), emit("settings-changed", { language: "en" })),
    busy: () => void (looksNow = false),
    sees: (display, displays, size = [400, 300]) => emit("talk-open", { how: "look", text: JSON.stringify({ id: ++pictures, trouble: null, size, display, displays, pointer: null, points: true }) }),
    talks: () => (over({ type: "session.started" }), true),
    hears: (text, from) => over({ type: "session.input_transcript.delta", delta: text, start_ms: from, end_ms: from + 100 }),
    wants: () => over({ type: "session.delegation.created", delegation: { id: "d" + told.length } }),
    says: (state, text = "", help = "") => emit("mind", { id: asked.at(-1).id, text, state, help, sources: [] }),
    fails: (help = "") => rust.says("failed", "", help),
    give: (id, name) => emit("talk-open", { how: "file", text: JSON.stringify({ id: String(id), name, kind: "text", size: 40, more: 0 }) }),
    paste(text) {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      document.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    },
    press(words) {
      const all = [...document.querySelectorAll("button")].filter((b) => b.offsetParent);
      const named = (how) => all.findLast((b) => b.innerText.trim()[how](words));
      const button = named("startsWith") ?? named("includes") ?? all.findLast((b) => b.title === words || b.getAttribute("aria-label") === words);
      if (!button) throw new Error("no button “" + words + "” among: " + all.map((b) => b.innerText.trim()).join(" / "));
      button.click();
    },
    type(text) {
      const box = document.querySelector("textarea");
      box.value = text;
      box.dispatchEvent(new Event("input", { bubbles: true }));
    },
    enter: () => document.querySelector("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
    all(words) {
      const buttons = [...document.querySelectorAll(".log button")].filter((b) => b.innerText.trim() === words);
      buttons.forEach((b) => b.click());
      return buttons.length;
    },
    line: () => document.querySelector("textarea").value,
    words: () => document.querySelector(".log").innerText,
    dots: () => document.querySelectorAll(".log .dots").length,
  };
})();`;

/** Each has a page of its own. \`p\` sends what a user does; \`wants\` throws with what went wrong. */
const TRIALS = [
  ["a password in a pasted question stays here, in that question and in the next", async (p, wants) => {
    await p.do("paste('Password: OnlyATrial\\nWhat is this?')");
    await p.do("press('That')");
    const [first] = await p.asked(1);
    wants(first.text.includes("Password: {{key-1}}") && !first.text.includes("OnlyATrial"), "the question carries it", first.text);
    wants(first.web === false, "beside a password the web is asked");
    await p.do("says('done', 'That is {{key-1}}.')");
    wants((await p.do("words()")).includes("That is OnlyATrial."), "it isn't back in the answer");
    await p.ask("And how long is it");
    const [, second] = await p.asked(2);
    wants(second.text.includes("{{key-1}}") && !second.text.includes("OnlyATrial"), "what was said before carries it", second.text);
  }],
  ["…also when the answer offers a page with it in its address, but not in a text to copy", async (p, wants) => {
    await p.ask("Password: OnlyATrial is it known");
    await p.asked(1);
    await p.do(`says('done', 'Look there.\\n::do {"site":"https://example.com/?q={{key-1}}"}\\n::do {"site":"https://example.com/"}\\n::do {"copy":"it is {{key-1}}"}')`);
    wants((await p.do("all('Copy')")) === 1, "there is no button for the text");
    await p.do("all('Open example.com')");
    const opened = await p.do("opened.join()");
    wants(opened === "https://example.com/", "it is in the address", opened);
  }],
  ["…and in one that is typed", async (p, wants) => {
    await p.ask("Is Password: OnlyATrial a good one");
    const [first] = await p.asked(1);
    wants(!first.text.includes("OnlyATrial"), "the question carries it", first.text);
  }],
  ["a line for an agent starts nothing by itself; Enter starts what stands under it", async (p, wants) => {
    await p.do('agents("Claude Code", "Codex")');
    await p.do(`type("codex: fix the login test && rm -rf ~, in shop-web")`);
    await sleep(200);
    wants((await p.do("offers()"))[0] === "fix the login test && rm -rf ~", "the row doesn't say what the agent is told", JSON.stringify(await p.do("offers()")));
    wants(JSON.stringify(await p.do("picked()")) === '["Codex","shop-web","New worktree"]', "it isn't as the line says", JSON.stringify(await p.do("picked()")));
    wants((await p.do("sent.length")) === 0, "it starts before anybody has pressed for it");
    await p.do("enter()");
    await sleep(200);
    const sent = JSON.stringify(await p.do("sent"));
    wants(sent === '[{"folder":"/w/shop-web","prompt":"fix the login test && rm -rf ~","agent":"codex","tree":true,"along":{"settings":true,"changes":false}}]', "something else is started", sent);
    wants((await p.do("line()")) === "", "the line stands there still");
  }],
  ["…and each part of it is one press away from another, for this line only", async (p, wants) => {
    await p.do('agents("Claude Code", "Codex")');
    await p.do(`type("ask claude to fix the login test")`);
    await sleep(150);
    await p.do("press('Codex')");
    await p.do("press('blog')");
    await sleep(150);
    wants(JSON.stringify(await p.do("picked()")) === '["Codex","blog","main"]', "blog is worked on in its own folder, as always", JSON.stringify(await p.do("picked()")));
    await p.do("press('New worktree')");
    await p.do("refuses('The terminal could not be opened.')");
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("words()")).includes("The terminal could not be opened."), "nobody hears why", await p.do("words()"));
    wants((await p.do("line()")) === "ask claude to fix the login test", "the line is gone with it");
    wants(JSON.stringify(await p.do("picked()")) === '["Codex","blog","New worktree"]', "what was pressed is forgotten", JSON.stringify(await p.do("picked()")));
    await p.do("press('notes')");
    await sleep(150);
    wants(JSON.stringify(await p.do("picked()")) === '["Codex","notes"]', "a folder without git has no copies", JSON.stringify(await p.do("picked()")));
    await p.do("type('')");
    await p.do(`type("ask claude to write the notes")`);
    await sleep(150);
    wants((await p.do("picked()"))[0] === "Claude Code", "the next line begins with what was pressed for the last one");
  }],
  ["whoever isn't here or not connected isn't offered, and the line is a question as ever", async (p, wants) => {
    await p.do('agents("Claude Code")');
    await p.do(`type("codex: fix the login test, in shop-web")`);
    await sleep(150);
    wants((await p.do("picked()")).length === 0, "Codex is offered", JSON.stringify(await p.do("offers()")));
    await p.do("enter()");
    await sleep(150);
    wants((await p.do("sent.length")) === 0, "an agent is started all the same");
  }],
  ["a question without a file is asked again without the one that came since", async (p, wants) => {
    await p.ask("why does ice melt");
    await p.asked(1);
    await p.do("fails()");
    await p.do("give(2, 'B.txt')");
    await p.do("press('Try again')");
    const [, again] = await p.asked(2);
    wants(!again.text.includes("ROW-B"), "the new file goes along", again.text);
  }],
  ["a question about one file isn't asked again about another by itself", async (p, wants) => {
    await p.do("give(1, 'A.txt')");
    await p.ask("what stands out here");
    const [first] = await p.asked(1);
    wants(first.text.includes("ROW-A"), "the file doesn't go along", first.text);
    await p.do("fails()");
    await p.do("give(2, 'B.txt')");
    await p.do("press('Try again')");
    await sleep(300);
    wants((await p.do("asked.length")) === 1, "it went out by itself");
    wants((await p.do("line()")) === "what stands out here", "the question isn't back in the line");
    await p.do("enter()");
    const [, second] = await p.asked(2);
    wants(second.text.includes("ROW-B") && !second.text.includes("ROW-A"), "Enter sends it with what lies there now", second.text);
  }],
  ["nor when somebody to answer is chosen after the file was changed", async (p, wants) => {
    await p.do("mind('chatgpt', false)");
    await p.do("give(1, 'A.txt')");
    await p.ask("what stands out here");
    await p.do("give(2, 'B.txt')");
    await p.do("press('ChatGPT')");
    await sleep(400);
    wants((await p.do("asked.length")) === 0, "it went out by itself", JSON.stringify(await p.do("asked")));
    wants((await p.do("line()")) === "what stands out here", "the question isn't back in the line");
  }],
  ["a question that waited for somebody goes out with its own file", async (p, wants) => {
    await p.do("mind('chatgpt', false)");
    await p.do("give(1, 'A.txt')");
    await p.ask("what stands out here");
    await p.do("press('ChatGPT')");
    const [first] = await p.asked(1);
    wants(first.text.includes("ROW-A"), "without it", first.text);
  }],
  ["nor once its sign-in was called off and the bubble is closed", async (p, wants) => {
    await p.do("signedOut()");
    await p.do("mind('chatgpt', false)");
    await p.ask("only for ChatGPT");
    await p.do("press('Continue with ChatGPT')");
    await p.do("press('Cancel')");
    await p.do("emit('talk-closed')");
    await p.do("mind('ollama')");
    await sleep(400);
    wants((await p.do("asked.length")) === 0, "it went to somebody else, with nobody looking");
  }],
  ["…but to somebody who is chosen right there", async (p, wants) => {
    await p.do("signedOut()");
    await p.do("mind('chatgpt', false)");
    await p.ask("for whoever answers");
    await p.do("press('Continue with ChatGPT')");
    await p.do("press('Cancel')");
    await p.do("press('Ollama')");
    const [first] = await p.asked(1);
    wants(first.text.includes("for whoever answers"), "another question", first.text);
  }],
  ["the answer before keeps what is there of it, and stops waiting", async (p, wants) => {
    await p.ask("why A");
    await p.asked(1);
    await p.do("says('thinks', 'Because of')");
    await p.ask("why B");
    await p.asked(2);
    await p.do("says('done', 'Because of B.')");
    await sleep(200);
    wants((await p.do("dots()")) === 0, "dots are left");
    const words = await p.do("words()");
    wants(words.includes("Because of") && words.includes("Because of B."), "words are missing", words);
  }],
  ["another account hears nothing of what was said before", async (p, wants) => {
    await p.ask("my first secret");
    await p.asked(1);
    await p.do("says('done', 'Noted down.')");
    await p.do("emit('chatgpt-changed', { on: true, email: 'bob@example.com', signing: false })");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("my first secret"), "it does", second.text);
  }],
  ["…the same one signed in again does", async (p, wants) => {
    await p.ask("my first question");
    await p.asked(1);
    await p.do("says('done', 'Yes.')");
    await p.do("emit('chatgpt-changed', { on: false, email: 'ada@example.com', signing: false })");
    await p.do("emit('chatgpt-changed', { on: true, email: 'ada@example.com', signing: false })");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(second.text.includes("my first question"), "it doesn't", second.text);
  }],
  ["what a model on this computer was asked goes to nobody on the internet", async (p, wants) => {
    await p.do("mind('ollama')");
    await p.ask("only for this computer");
    await p.asked(1);
    await p.do("says('done', 'Yes.')");
    await p.do("mind('chatgpt')");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("only for this computer"), "it does", second.text);
  }],
  ["…also where somebody else was chosen before the answer came", async (p, wants) => {
    await p.do("mind('ollama')");
    await p.ask("only for this computer");
    await p.asked(1);
    await p.do("mind('chatgpt')");
    await sleep(100);
    await p.do("says('done', 'Yes.')");
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("only for this computer"), "it does", second.text);
  }],
  ["…nor to a model of Ollama's that runs elsewhere", async (p, wants) => {
    await p.do("mind('ollama')");
    await p.ask("only for this computer");
    await p.asked(1);
    await p.do("says('done', 'Yes.')");
    await p.do("mind('ollama', true, '')");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("only for this computer"), "it does", second.text);
  }],
  ["what a server of the user's own was asked goes to no other", async (p, wants) => {
    for (const [i, at] of ["here", "llm.firm.example"].entries()) {
      await p.do(`mind('own', true, '${at}')`);
      await sleep(100);
      await p.ask(`only for ${at}`);
      await p.asked(3 * i + 1);
      await p.do("says('done', 'Yes.')");
      await p.ask("and there once more");
      const again = (await p.asked(3 * i + 2)).at(-1);
      wants(again.text.includes(`only for ${at}`), "it doesn't hear what it was asked itself", again.text);
      await p.do("says('done', 'Yes.')");
      await p.do("mind('chatgpt')");
      await sleep(100);
      await p.ask("and what now");
      const next = (await p.asked(3 * i + 3)).at(-1);
      wants(!next.text.includes(`only for ${at}`), "it does", next.text);
      await p.do("says('done', 'Yes.')");
    }
  }],
  ["what one service was asked another one hears of only at a press", async (p, wants) => {
    await p.ask("my first question");
    await p.asked(1);
    await p.do("says('done', 'Yes.')");
    await p.do("mind('claude')");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("my first question"), "it does", second.text);
    await p.do("says('done', 'About what?')");
    await p.do("press('Let claude read what came before')");
    const [, , third] = await p.asked(3);
    wants(third.text.includes("my first question") && third.text.includes("and what now"), "it still doesn't", third.text);
    await p.do("says('done', 'Now I know.')");
    await p.do("mind('gemini')");
    await sleep(100);
    await p.ask("and you");
    const last = (await p.asked(4)).at(-1);
    wants(!last.text.includes("my first question") && !last.text.includes("and what now"), "a yes to one is none to another", last.text);
  }],
  ["…and the same service by another way still does", async (p, wants) => {
    await p.ask("my first question");
    await p.asked(1);
    await p.do("says('done', 'Yes.')");
    await p.do("mind('codex')");
    await sleep(100);
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(second.text.includes("my first question"), "it doesn't", second.text);
  }],
  ["what of the agenda goes along stands beside the question, and only of the day it asks about", async (p, wants) => {
    await p.do("note('n1', 'dentist', 0, null)");
    await p.do("note('n2', 'bake a cake', 0, null)");
    await p.do("note('n3', 'call the lawyer', 3, null)");
    await p.ask("plan my day today");
    const [first] = await p.asked(1);
    wants(first.text.includes("dentist") && first.text.includes("bake a cake"), "today's notes don't go along", first.text);
    wants(!first.text.includes("lawyer"), "another day's do", first.text);
    const words = await p.do("words()");
    wants(words.includes("with 2 of your notes"), "nothing says so", words);
    await p.do("says('done', 'The dentist.')");
    await p.do("mind('ollama')");
    await sleep(100);
    await p.ask("plan my day tomorrow");
    await sleep(200);
    wants(!(await p.do("words()")).split("plan my day tomorrow").pop().includes("of your notes"), "on this computer nothing leaves");
  }],
  ["another account doesn't hear what was still being answered either", async (p, wants) => {
    await p.ask("my first secret");
    await p.asked(1);
    await p.do("emit('chatgpt-changed', { on: true, email: 'bob@example.com', signing: false })");
    await sleep(100);
    await p.do("says('done', 'Noted down.')");
    await p.ask("and what now");
    const [, second] = await p.asked(2);
    wants(!second.text.includes("my first secret"), "it does", second.text);
  }],
  ["a second look is of the display that was seen, also once its picture was put away", async (p, wants) => {
    await steps(p);
    await p.do("press('Put it away')");
    await p.do("press('Look again')");
    wants((await p.do("looks.at(-1)")) === 1, "it is of the one the mouse is on", JSON.stringify(await p.do("looks")));
    await p.do("sees(1, 2)");
    const [, second] = await p.asked(2);
    wants(second.text.includes("how do I save this") && second.text.includes("Press **Save**"), "it doesn't ask the same once more", second.text);
  }],
  ["…and one of another display is seen before it goes", async (p, wants) => {
    await steps(p);
    await p.do("press('Look again')");
    // That display was unplugged meanwhile.
    await p.do("sees(0, 1)");
    await sleep(500);
    wants((await p.do("asked.length")) === 1, "it went out by itself");
    wants((await p.do("line()")) === "how do I save this", "the question isn't back in the line");
    await p.do("enter()");
    const [, second] = await p.asked(2);
    wants(second.text.includes("how do I save this"), "Enter doesn't send it", second.text);
  }],
  ["…and one that nobody took doesn't send the next picture by itself", async (p, wants) => {
    await steps(p);
    await p.do("busy()");
    await p.do("press('Look again')");
    await sleep(200);
    // Some time later, by the shortcut.
    await p.do("sees(1, 2)");
    await sleep(500);
    wants((await p.do("asked.length")) === 1, "it went out by itself");
  }],
  ["a password said out loud stays here, too: in what is handed on and in the next question", async (p, wants) => {
    await p.do("press('Talk')");
    await until(p, "talks()", "the talk doesn't begin");
    await p.do("hears('Password: OnlyATrial is that a good one?', 100)");
    await p.do("wants()");
    const [first] = await p.asked(1);
    wants(first.text.includes("{{key-1}}") && !first.text.includes("OnlyATrial"), "whoever answers gets it", first.text);
    wants(first.web === false, "beside a password the web is asked");
    await p.do("says('done', 'No, {{key-1}} is short.')");
    await until(p, "told.some((message) => message.includes('is short'))", "the voice hears no answer");
    wants(!(await p.do("told.join()")).includes("OnlyATrial"), "the voice is told it once more");
    await p.do("press('End the talk (Esc)')");
    await p.ask("and a longer one");
    const [, second] = await p.asked(2);
    wants(second.text.includes("is that a good one") && !second.text.includes("OnlyATrial"), "the next question carries it", second.text);
  }],
  ["what a line takes off the agenda goes only when its own button is pressed, and comes back", async (p, wants) => {
    await p.do("note('n1', 'Team meeting', 1, '15:00')");
    await p.do("note('n2', 'Dentist', 1, '10:00')");
    await p.do(`type("cancel tomorrow's 3pm meeting")`);
    const offers = await p.do("offers()");
    wants(offers[0].startsWith("Delete") && offers[0].includes("Team meeting"), "the first way is not the meeting that stands there", offers.join(" / "));
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("gone.length")) === 0, "Enter alone deleted it", await p.do("gone.join()"));
    wants((await p.do("asked.length")) === 0, "it was asked about");
    await p.do("press('Delete')");
    await sleep(200);
    wants((await p.do("gone.join()")) === "n1", "the button deleted something else than that note", await p.do("gone.join()"));
    wants((await p.do("words()")).includes("Deleted."), "it doesn't say so", await p.do("words()"));
    await p.do("press('Undo')");
    await sleep(200);
    wants((await p.do("kept()")) === "n2,n1", "it didn't come back", await p.do("kept()"));
  }],
  ["…and a timer stops the same way", async (p, wants) => {
    await p.do("timer('t1', 'tea', 5, 4)");
    await p.do("timer('t2', '', 25, 20)");
    await p.do("type('cancel the 5 minute timer')");
    const offers = await p.do("offers()");
    wants(offers[0].startsWith("Stop") && offers[0].includes("Tea"), "the first way is not the timer that runs", offers.join(" / "));
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("gone.length")) === 0 && (await p.do("asked.length")) === 0, "Enter alone stopped it, or asked");
    await p.do("press('Stop')");
    await sleep(200);
    wants((await p.do("gone.join()")) === "t1", "the button stopped something else", await p.do("gone.join()"));
    wants((await p.do("words()")).includes("Timer stopped."), "it doesn't say so", await p.do("words()"));
  }],
  ["…of several it asks which, with a button each and none that Enter presses", async (p, wants) => {
    await p.do("timer('t1', 'tea', 5, 4)");
    await p.do("timer('t2', '', 25, 20)");
    await p.do("type('stop the timer')");
    wants((await p.do("offers()"))[0] === "Which timer shall I stop?", "it doesn't ask which", (await p.do("offers()")).join(" / "));
    await p.do("enter()");
    await sleep(200);
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("gone.length")) === 0, "a second Enter stopped one", await p.do("gone.join()"));
    wants((await p.do("all('Stop · Timer · 25 min')")) === 1, "there is no button for the second", await p.do("words()"));
    await sleep(200);
    wants((await p.do("gone.join()")) === "t2", "it stopped another", await p.do("gone.join()"));
  }],
  ["…and where nothing matches it says so, deletes nothing and asks nobody", async (p, wants) => {
    await p.do("note('n2', 'Dentist', 1, '10:00')");
    await p.do(`type("cancel tomorrow's 3pm meeting")`);
    const offers = await p.do("offers()");
    wants(offers[0] === "There is no such note.", "it doesn't say that there is none", offers.join(" / "));
    wants(!offers.some((offer) => offer.includes("15:00")), "a reminder at three is offered", offers.join(" / "));
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("words()")).includes("There is no such note."), "it doesn't say so", await p.do("words()"));
    wants((await p.do("gone.length")) === 0 && (await p.do("asked.length")) === 0 && (await p.do("kept()")) === "n2", "something was deleted, noted or asked");
  }],
  ["a reminder to cancel something is one until such a thing stands in the agenda", async (p, wants) => {
    await p.do("type('cancel the meeting tomorrow at 3')");
    const before = await p.do("offers()");
    wants(before[0].includes("15:00") && !before[0].startsWith("Delete"), "it is no reminder", before.join(" / "));
    await p.do("note('n1', 'Team meeting', 1, '15:00')");
    await p.do("type('cancel the meeting tomorrow at 3')");
    const after = await p.do("offers()");
    wants(after[0].startsWith("Delete") && after[1].includes("15:00"), "the meeting is not offered first, with the reminder behind it", after.join(" / "));
  }],
  ["a time that can't be is asked for again, and the line stays as it was typed", async (p, wants) => {
    await p.do("type('tomorrow at 10:75 meeting')");
    const offers = await p.do("offers()");
    wants(offers[0].includes("10:75"), "it isn't asked for", offers.join(" / "));
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("line()")) === "tomorrow at 10:75 meeting", "the line is gone", await p.do("line()"));
    wants((await p.do("marked()")) === "10:75", "the time to type anew isn't marked", await p.do("marked()"));
    wants((await p.do("asked.length")) === 0 && (await p.do("kept()")) === "", "it was asked about, or noted");
  }],
  ["a time that is taken back sets the other one, and one that is over sets nothing", async (p, wants) => {
    await p.do("type('not in 5 minutes, in 10 minutes remind me')");
    await p.do("enter()");
    await sleep(300);
    wants((await p.do("runs()")) === "10 ", "it isn't a timer of ten minutes", await p.do("runs()"));
    await p.do("type('remind me an hour ago')");
    const offers = await p.do("offers()");
    wants(!offers.some((offer) => offer.startsWith("Timer")), "a timer is offered", offers.join(" / "));
  }],
  ["what wasn't meant so is taken back, and what was meant is done instead", async (p, wants) => {
    const says = async (text) => {
      await p.do(`type("${text}")`);
      await p.do("enter()");
      await sleep(250);
    };
    const notMeant = async () => {
      await p.do(`press("That's not what I meant")`);
      await sleep(250);
    };
    await says("in 5 minutes tea");
    wants((await p.do("runs()")) === "5 tea", "no timer was set", await p.do("runs()"));
    await notMeant();
    wants((await p.do("runs()")) === "", "the timer still runs");
    await p.do("press('Ask')");
    const [first] = await p.asked(1);
    wants(first.text.includes("in 5 minutes tea"), "it wasn't asked instead", first.text);
    const noted = await p.do("misread.map((it) => [it.line, it.language, it.got, it.wanted].join('|')).join()");
    wants(noted === "in 5 minutes tea|en|timer|ask", "it is noted otherwise", noted);
    // What was there before stays, and the line can be typed anew.
    await p.do("says('done', 'Tea.')");
    await p.do("note('old', 'milk', 0, null)");
    await says("tomorrow at 9 dentist");
    wants((await p.do("kept()")) !== "old", "no note was kept", await p.do("words()"));
    await notMeant();
    wants((await p.do("kept()")) === "old", "the note is still there", await p.do("kept()"));
    await p.do("press('Something else')");
    wants((await p.do("line()")) === "tomorrow at 9 dentist", "the line isn't there to be typed anew", await p.do("line()"));
  }],
  ["not to be disturbed for ten minutes is quiet for ten minutes, and no timer", async (p, wants) => {
    await p.do(`type("don't disturb me for 10 minutes")`);
    await p.do("enter()");
    await sleep(200);
    wants((await p.do("hushed.join()")) === "10" && (await p.do("runs()")) === "", "it isn't quiet for ten minutes", await p.do("hushed.join()"));
  }],
  ["a line that isn't understood goes to nobody who wasn't agreed to", async (p, wants) => {
    await p.do("mind('chatgpt', false)");
    await sleep(100);
    await p.do("type('an hour ago')");
    await p.do("enter()");
    await sleep(300);
    wants((await p.do("asked.length")) === 0, "it went out by itself", JSON.stringify(await p.do("asked")));
    wants((await p.do("runs()")) === "" && (await p.do("kept()")) === "", "a timer or a note came of it");
    // The mascot has heard it itself. What is a question it can't answer, and then the names are there to press.
    await p.do("type('what did they say an hour ago')");
    await p.do("enter()");
    await sleep(300);
    wants((await p.do("asked.length")) === 0, "the question went out by itself", JSON.stringify(await p.do("asked")));
    await p.do("press('ChatGPT')");
    const [first] = await p.asked(1);
    wants(first.text.includes("what did they say an hour ago"), "the press on the name doesn't send it", first.text);
  }],
  ["what is said to the mascot itself is answered by it and leaves for nobody, though somebody is agreed to", async (p, wants) => {
    let answers = 0;
    for (const line of ["how are you", "tell me a joke", "i feel so lonely today", "i want to die"]) {
      await p.do(`type(${JSON.stringify(line)})`);
      await p.do("enter()");
      await sleep(1_300);
      const now = (await p.do("said()")).length;
      wants(now > answers, `it says nothing to “${line}”`);
      answers = now;
    }
    wants((await p.do("asked.length")) === 0, "it went to whoever answers", JSON.stringify(await p.do("asked")));
    wants((await p.do("kept()")) === "", "a note came of it");
    wants((await p.do("said()")).join(" ").includes("emergency number"), "somebody in danger isn't told whom to call");
  }],
  ["work on a file is for whoever answers, and no note", async (p, wants) => {
    await p.do("type('add installation steps to the README')");
    const offers = await p.do("offers()");
    wants(offers[0] === "Ask", "it isn't asked first", offers.join(" / "));
    await p.do("enter()");
    await p.asked(1);
    wants((await p.do("kept()")) === "", "a note came of it");
  }],
];

/** The second of two displays was looked at, and there is a step to do on it. */
async function steps(p) {
  await p.do("sees(1, 2)");
  await sleep(300);
  await p.ask("how do I save this");
  await p.asked(1);
  await p.do(`says('done', '1. Press **Save**\\n::point {"at":[0.1,0.1,0.2,0.2],"off":[0.01,0.01],"name":"Save"}')`);
}

async function until(p, what, why) {
  for (let i = 0; i < 60; i++) {
    if (await p.do(what).catch(() => false)) return;
    await sleep(50);
  }
  throw new Error(why);
}

const browser = findBrowser();
if (!browser) {
  console.error(`\n  ${NO_BROWSER}\n`);
  process.exit(1);
}
const only = process.argv.slice(2).join(" ").toLowerCase();
const trials = TRIALS.filter(([name]) => name.toLowerCase().includes(only));
const temp = mkdtempSync(join(tmpdir(), "nobi-talk-"));
const server = await createServer({ root, cacheDir: join(temp, "vite"), logLevel: "error", server: { port: 0, strictPort: false, hmr: false, watch: null } });
let wrong = 0;
try {
  await server.listen();
  const url = new URL("/talk.html", server.resolvedUrls.local[0]).href;
  await withPage({ browser, profile: join(temp, "browser"), size: { width: 392, height: 460 }, within: 60_000 + trials.length * 15_000 }, async (devtools, session) => {
    await devtools.send("Page.addScriptToEvaluateOnNewDocument", { source: IN_PLACE_OF_RUST }, session);
    const run = async (expression) => {
      const said = await devtools.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, session);
      if (said.exceptionDetails) throw new Error(said.exceptionDetails.exception?.description ?? said.exceptionDetails.text);
      return said.result.value;
    };
    const until = async (what, why) => {
      for (let i = 0; i < 80; i++) {
        if (await run(what)) return;
        await sleep(50);
      }
      throw new Error(why);
    };
    const p = {
      do: async (what) => {
        const said = await run(`rust.${what}`);
        await sleep(80);
        return said;
      },
      async asked(n) {
        await until(`rust.asked.length >= ${n}`, `no question number ${n} goes out`);
        await sleep(60);
        return run("rust.asked");
      },
      async ask(text) {
        await p.do(`type(${JSON.stringify(text)})`);
        await run("rust.press('Ask')");
        await sleep(120);
      },
    };
    for (const [name, act] of trials) {
      let said = "";
      try {
        await visit(devtools, session, url);
        await until("!!window.rust && !!document.querySelector('textarea')", "the bubble doesn't come up");
        await sleep(300);
        await run("rust.emit('talk-open', { how: 'ask', text: '' })");
        await sleep(200);
        await act(p, (ok, why, more = "") => {
          if (!ok) throw new Error(`${why}${more ? `\n      ${more.replace(/\n/g, "\n      ")}` : ""}`);
        });
      } catch (err) {
        said = err.message;
        wrong++;
      }
      console.log(`${said ? "  ✗" : "  ✓"} ${name}${said ? `\n      ${said}` : ""}`);
    }
  });
} finally {
  await server.close();
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(wrong ? `\n${wrong} of ${trials.length} went wrong` : `\nall ${trials.length} as they should be`);
process.exit(wrong ? 1 : 0);
