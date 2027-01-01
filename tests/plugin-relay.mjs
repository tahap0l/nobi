// A relay that only writes down what Nobi's plugins tell it, and says what a test has it say. What the real one
// makes of it is tested in Rust (hook/src/spelling.rs), and each plugin with its real agent by hand.
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

/**
 * The app's word for each event, by its type: an object, a text as it is, "missing" for no relay, "waits" for none yet.
 * `ended`: relays that were ended while they waited.
 */
export const relay = { words: {}, told: [], ended: 0 };

export function forget() {
  relay.words = {};
  relay.told = [];
  relay.ended = 0;
}

/** What was told of one type of event. */
export const toldOf = (type) => relay.told.filter((event) => event.type === type);

globalThis.nobiSpawn = (command, args, options) => {
  const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stdin: new EventEmitter() });
  let over = false;
  // As Node ends a child whose signal is given.
  options.signal?.addEventListener("abort", () => {
    if (over) return;
    relay.ended++;
    child.emit("error", new Error("AbortError"));
  });
  child.stdin.end = (text) => {
    const event = { command, args, ...JSON.parse(text) };
    relay.told.push(event);
    // Who doesn't listen is told nothing, as by the real one.
    const word = event.hears ? relay.words[args[1]] : undefined;
    const says = (word) => {
      if (word) child.stdout.emit("data", typeof word === "string" ? word : JSON.stringify(word));
      over = true;
      child.emit("close");
    };
    if (word === "waits") return;
    if (word instanceof Promise) return void word.then(says);
    setImmediate(() => (word === "missing" ? child.emit("error", new Error("ENOENT")) : says(word)));
  };
  return child;
};

/** The plugin, with that relay. */
export async function load(file) {
  const source = readFileSync(new URL(`../src-tauri/plugins/${file}`, import.meta.url), "utf8")
    .replace("__RELAY__", '"/nobi-hook"')
    .replace(/import \{ spawn \} from ["']node:child_process["']/, "const spawn = globalThis.nobiSpawn");
  return import(`data:text/javascript,${encodeURIComponent(file.endsWith(".ts") ? stripTypeScriptTypes(source) : source)}`);
}

/** Until whatever was started without waiting for it is through. */
export const settled = async (turns = 6) => {
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
};
