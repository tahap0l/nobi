// The approval card under a real mouse and keyboard: which request a press answers while cards
// come and go under it. It hangs on where things are on the screen and on tenths of a second, so
// no unit test sees it, and it is what keeps a click from approving what nobody has read.
//
//   npm run check:card            # all of it, in about a minute
//   npm run check:card -- hold    # only what has that word in its name
//
// Starts a dev server and a browser without a window of its own (browser.mjs; NOBI_EDGE names
// another browser). Rust, which refuses most of this once more, isn't there: this is the page alone.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import { NO_BROWSER, findBrowser, sleep, visit, withPage } from "./browser.mjs";

const root = resolve(import.meta.dirname, "..");

/**
 * What waits (`A` is LOW, `A!` HIGH, `A!!` CRITICAL, `A?` MEDIUM; the first is in front), what is
 * done, what has gone out by then, and who still waits.
 */
const TRIALS = [
  ["a click on Allow allows that card", "A", (p) => p.click("Allow"), ["A allow"], ""],
  ["a click on Deny denies that card", "A", (p) => p.click("Deny"), ["A deny"], ""],
  ["a press isn't handed on to the card that takes its place", "A B", async (p) => {
    await p.press("Allow");
    await p.gone("A");
    await sleep(100);
    await p.release();
  }, [], "B"],
  ["…nor when it is let go of long after", "A B", async (p) => {
    await p.press("Allow");
    await p.gone("A");
    await sleep(900);
    await p.release();
  }, [], "B"],
  ["a double click answers one card", "A B", (p) => p.click("Allow", 2), ["A allow"], "B"],
  ["a click that comes as the next card has just come up answers nothing", "A B", async (p) => {
    await p.at("Allow");
    await p.gone("A");
    await p.call("drawn");
    await p.clickHere();
  }, [], "B"],

  ["a hold to its end allows", "A!", (p) => p.hold("Hold", 2500), ["A allow_confirmed"], ""],
  ["a hold kept up for longer answers one card", "A! B!", (p) => p.hold("Hold", 5000), ["A allow_confirmed"], "B"],
  ["a hold isn't handed on to the next card", "A! B!", async (p) => {
    await p.press("Hold");
    await sleep(400);
    await p.gone("A");
    await sleep(3000);
    await p.release();
  }, [], "B"],
  ["a hold ends where the pointer leaves the button", "A!", async (p) => {
    await p.press("Hold");
    await sleep(400);
    await p.slide(0, 120);
    await sleep(100);
    await p.slide(0, -120);
    await sleep(2500);
    await p.release();
  }, [], "A"],
  ["two short holds are none", "A!", async (p) => {
    await p.hold("Hold", 600);
    await p.hold("Hold", 600);
  }, [], "A"],
  ["a hold that nobody saw begin ends at once, and says to hold once more", "A!", async (p) => {
    await p.call("blind", 1);
    await p.press("Hold");
    await sleep(500);
    if (!(await p.call("says")).includes("Hold it once more.")) throw new Error("the card doesn't say so: " + (await p.call("says")));
    await sleep(2500);
    await p.release();
  }, [], "A"],
  ["…and the next one, which is seen, allows", "A!", async (p) => {
    await p.call("blind", 1);
    await p.hold("Hold", 400);
    await p.hold("Hold", 2500);
  }, ["A allow_confirmed"], ""],
  ["a click that nobody saw allows nothing, and says to click once more", "A", async (p) => {
    await p.call("blind", 1);
    await p.click("Allow");
    await sleep(300);
    if (!(await p.call("says")).includes("Click once more.")) throw new Error("the card doesn't say so: " + (await p.call("says")));
    await sleep(700);
    await p.click("Allow");
  }, ["A allow"], ""],
  ["a click is no hold", "A!!", (p) => p.click("Hold"), [], "A"],
  ["a critical request that joins ends the hold", "A!", async (p) => {
    await p.press("Hold");
    await sleep(400);
    await p.ask("B!!");
    await sleep(2500);
    await p.release();
  }, [], "A,B"],

  ["neither Enter nor Space allows", "A B", async (p) => {
    await p.focus("Allow");
    await p.key("Enter");
    await p.key(" ");
  }, [], "A,B"],
  ["Enter twice in a row denies one card", "A B C", async (p) => {
    await p.focus("Deny");
    await Promise.all([p.key("Enter"), p.key("Enter")]);
  }, ["A deny"], "B,C"],
  ["Enter kept down denies one card", "A B C", async (p) => {
    await p.focus("Deny");
    await p.key("Enter", 1500);
  }, ["A deny"], "B,C"],
  ["Space let go of over the next card does nothing", "A B", async (p) => {
    await p.focus("Deny");
    await p.keyDown(" ");
    await p.gone("A");
    await sleep(900);
    await p.keyUp(" ");
  }, [], "B"],
  ["the shortcuts answer the card in front", "A B C", async (p) => {
    await p.at("Allow");
    await p.run("nobi.island.onHotkey('deny')");
    await p.over("A");
    await p.at("Allow");
    await p.run("nobi.island.onHotkey('allow')");
  }, ["A deny", "B allow"], "C"],
  ["the deny shortcut doesn't reach a card nobody has seen", "A B", async (p) => {
    await p.at("Allow");
    await p.gone("A", "deny");
    await p.call("drawn");
    await p.run("nobi.island.onHotkey('deny')");
  }, [], "B"],
  ["nor does the allow shortcut", "A B", async (p) => {
    await p.at("Allow");
    await p.gone("A", "allow");
    await p.call("drawn");
    await p.run("nobi.island.onHotkey('allow')");
  }, [], "B"],

  ["“Allow all” allows what it lists", "A B C", (p) => p.click("Allow all"), ["all A,B,C"], ""],
  ["one that joins during the press isn't allowed with them", "A B C", async (p) => {
    await p.press("Allow all");
    await p.ask("D");
    await sleep(100);
    await p.release();
  }, [], "A,B,C,D"],
  ["nor one that joined just before it", "A B C", async (p) => {
    await p.at("Allow all");
    await p.ask("D");
    await p.clickHere();
  }, [], "A,B,C,D"],
  ["it is, once it has been in sight", "A B C", async (p) => {
    await p.ask("D");
    await p.click("Allow all");
  }, ["all A,B,C,D"], ""],
  ["one that goes during the press takes the press along", "A B C", async (p) => {
    await p.press("Allow all");
    await p.gone("B");
    await sleep(100);
    await p.release();
  }, [], "A,C"],
  ["only LOW ones are among them", "A B C?", (p) => p.click("Allow all"), ["all A,B"], "C"],
  ["more than fit are allowed only once they have all been in sight", "A B C D E F G H I J K L", (p) => p.click("Allow all"), [], "A,B,C,D,E,F,G,H,I,J,K,L"],

  ["“don't ask again” stays with the card it was ticked on", "A B", async (p) => {
    await p.tick();
    await p.gone("A");
    await p.click("Allow");
  }, ["B allow"], ""],
  ["…and goes out with it", "A", async (p) => {
    await p.tick();
    await p.click("Allow");
  }, ["A allow remember"], ""],
  ["a reason pressed as its card goes denies nobody", "A B", async (p) => {
    await p.click("Deny with a reason");
    await p.at("Don't do this.");
    await p.gone("A");
    await p.release(await p.pressHere());
  }, [], "B"],
];

/** In the page: requests come and go as Rust would say it, and what would go to Rust is written down. */
const IN_PAGE = `(async () => {
  const { Bridge } = await import("/src/core/bridge.ts");
  const sent = [];
  Bridge.approvalAck = async () => true;
  // As pipe.rs does it: so many presses are kept from Rust.
  let unseen = 0, refuses = false;
  Bridge.pressBegins = async () => { await new Promise((r) => setTimeout(r, 120)); refuses = unseen > 0; if (refuses) unseen--; return !refuses; };
  Bridge.approvalDecision = async (id, what, more) => {
    await new Promise((r) => setTimeout(r, 150));
    if (refuses && what !== "deny") throw "press_again";
    return decided(id, what, more);
  };
  const decided = (id, what, more) => (sent.push(id + " " + what + (more?.remember ? " remember" : "")), true);
  Bridge.approvalAllowLow = async (_, ids) => (sent.push("all " + ids.join()), ids.length);
  Bridge.approvalRespond = async (id) => (sent.push(id + " answer"), true);
  Bridge.approvalDecline = async (id) => void sent.push(id + " terminal");
  const buttons = () => [...document.querySelectorAll(".view.on button")].filter((b) => b.offsetParent && getComputedStyle(b).visibility === "visible");
  const name = (b) => b.innerText.trim().replace(/\\s+/g, " ") || b.title || b.getAttribute("aria-label") || "";
  const find = (what) => buttons().find((b) => name(b) === what) ?? buttons().find((b) => name(b).startsWith(what));
  window.card = {
    ask(id, level) {
      const command = "npm run " + id.toLowerCase();
      nobi.inject({ hook_event_name: "PermissionRequest", request_id: id, session_id: "s-" + id, cwd: "/w/" + id, tool_name: "Bash", tool_input: { command }, grantable: true,
        risk: { level, engineLevel: level, kind: "command", target: command, findings: [], preview: null } });
    },
    gone(id, key) {
      nobi.island.dropApproval(id, "gone", true);
      if (key) nobi.island.onHotkey(key);
    },
    drawn: () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    blind: (times) => { unseen = times; },
    says: () => document.querySelector(".view.on")?.innerText ?? "",
    waiting: () => nobi.State.approvals.map((a) => a.requestId).join(),
    sent: () => sent.splice(0),
    clear() {
      for (const a of [...nobi.State.approvals]) nobi.island.dropApproval(a.requestId, "gone", true);
      nobi.State.sessions = [];
      nobi.State.notify();
    },
    /** Where a button is, once nothing on the card moves or waits any more. */
    async at(what) {
      const place = () => {
        const b = find(what), r = b?.getBoundingClientRect();
        return b && !document.querySelector(".view.on .arming, .view.on.arming") ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      };
      for (let last = "", same = 0, i = 0; i < 100; i++) {
        const at = place(), now = JSON.stringify(at);
        same = at && now === last ? same + 1 : 0;
        if (same >= 4) return at;
        last = now;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw new Error("no button “" + what + "” among: " + buttons().map(name).join(" / "));
    },
    focus: (what) => find(what).focus(),
    box() {
      const r = document.querySelector(".view.on input[type=checkbox]").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    },
  };
})()`;

const LEVELS = { "": "low", "?": "medium", "!": "high", "!!": "critical" };
const KEYS = { Enter: { code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }, " ": { code: "Space", windowsVirtualKeyCode: 32, text: " " } };

/** The hands: what a person does at the card, by the words on its buttons. */
function hands(devtools, sessionId) {
  let here = { x: 5, y: 610 };
  const run = async (expression) => {
    const said = await devtools.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (said.exceptionDetails) throw new Error(said.exceptionDetails.exception?.description ?? said.exceptionDetails.text);
    return said.result.value;
  };
  const call = (what, ...args) => run(`card.${what}(${args.map((a) => JSON.stringify(a)).join(",")})`);
  const mouse = (type, buttons, clickCount = 1) =>
    devtools.send("Input.dispatchMouseEvent", { type, ...here, button: type === "mouseMoved" ? "none" : "left", buttons, clickCount }, sessionId);
  const move = async (to, buttons = 0) => {
    here = to;
    await mouse("mouseMoved", buttons);
  };
  const key = (type, which, autoRepeat = false) =>
    devtools.send("Input.dispatchKeyEvent", { type, key: which, ...KEYS[which], ...(type === "keyUp" ? { text: undefined } : {}), autoRepeat }, sessionId);
  const p = {
    run,
    call,
    away: () => move({ x: 5, y: 610 }),
    ask: (...ids) => run(`${ids.map((id) => `card.ask("${id.replace(/\W/g, "")}", "${LEVELS[id.replace(/\w/g, "")]}")`).join(";")}; card.drawn()`),
    /** The request is over; `shortcut` comes in the same moment. */
    gone: (id, shortcut) => call("gone", id, shortcut ?? null),
    async at(what) {
      await move(await call("at", what));
    },
    pressHere: () => mouse("mousePressed", 1),
    async press(what) {
      await p.at(what);
      await p.pressHere();
    },
    release: () => mouse("mouseReleased", 0),
    slide: (x, y) => move({ x: here.x + x, y: here.y + y }, 1),
    /** All at once, however slow this computer is: a hand is quicker than a word there and back. */
    clickHere: (times = 1) =>
      Promise.all(Array.from({ length: times }, (_, i) => [mouse("mousePressed", 1, i + 1), mouse("mouseReleased", 0, i + 1)]).flat()),
    async click(what, times) {
      await p.at(what);
      await p.clickHere(times);
    },
    async hold(what, ms) {
      await p.press(what);
      await sleep(ms);
      await p.release();
    },
    /** Until what was just answered has made way: on a slow computer its card stands there for a moment longer. */
    async over(id) {
      for (let i = 0; (await call("waiting")).split(",").includes(id); i++) {
        if (i > 100) throw new Error(`${id} is still waiting`);
        await sleep(50);
      }
      await call("drawn");
    },
    async focus(what) {
      await call("at", what);
      await call("focus", what);
    },
    keyDown: (which) => key("keyDown", which),
    keyUp: (which) => key("keyUp", which),
    async key(which, ms = 0) {
      const down = [key("keyDown", which)];
      for (let t = 0; t < ms; t += 50) {
        await sleep(50);
        down.push(key("keyDown", which, true));
      }
      await Promise.all([...down, key("keyUp", which)]);
    },
    async tick() {
      await call("at", "Allow");
      await move(await call("box"));
      await p.pressHere();
      await p.release();
    },
  };
  return p;
}

const browser = findBrowser();
if (!browser) {
  console.error(`\n  ${NO_BROWSER}\n`);
  process.exit(1);
}
const only = process.argv.slice(2).join(" ").toLowerCase();
const trials = TRIALS.filter(([name]) => name.toLowerCase().includes(only));
const temp = mkdtempSync(join(tmpdir(), "nobi-card-"));
const server = await createServer({
  root,
  cacheDir: join(temp, "vite"),
  logLevel: "error",
  // Nothing may be loaded anew on the way: what is written down below would be another page's.
  server: { port: 0, strictPort: false, hmr: false, watch: null },
});
let wrong = 0;
try {
  await server.listen();
  const url = new URL("/?demo=empty&lang=en&tone=day", server.resolvedUrls.local[0]).href;
  const size = { width: 760, height: 640 };
  await withPage({ browser, profile: join(temp, "browser"), size, within: 60_000 + trials.length * 15_000 }, async (devtools, session) => {
    await devtools.send("Emulation.setFocusEmulationEnabled", { enabled: true }, session);
    await visit(devtools, session, url);
    const p = hands(devtools, session);
    for (let i = 0; !(await p.run("!!window.nobi && !!document.querySelector('.view.on')")); i++) {
      if (i > 200) throw new Error("the island doesn't come up");
      await sleep(100);
    }
    await p.run(IN_PAGE);
    for (const [name, asked, act, wanted, left] of trials) {
      await p.call("clear");
      await p.away();
      await sleep(400);
      await p.call("sent");
      let said = "";
      try {
        await p.ask(...asked.split(" "));
        await act(p);
        await sleep(300);
      } catch (err) {
        said = err.message.split("\n")[0];
        await p.release();
      }
      const [sent, waiting] = [await p.call("sent"), await p.call("waiting")];
      if (!said && (sent.join(" | ") !== wanted.join(" | ") || waiting !== left)) {
        said = `sent [${sent.join(" | ")}], waiting [${waiting}]; wanted [${wanted.join(" | ")}], [${left}]`;
      }
      console.log(`  ${said ? "✗" : "✓"} ${name}${said ? `\n      ${said}` : ""}`);
      if (said) wrong++;
    }
  });
} finally {
  await server.close();
  rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
console.log(wrong ? `\n  ${wrong} of ${trials.length} went wrong.\n` : `\n  The card answers for what was pressed, ${trials.length} times.\n`);
process.exit(wrong || !trials.length ? 1 : 0);
