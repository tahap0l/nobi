// What stands for an AI or an agent: its owner's mark, where there is a file of it in src/assets/marks (README.md there
// says where each is from, and what its owner asks for); else, where its program is installed on this computer, the
// picture the system itself shows for that (src-tauri/src/app_icon.rs); else two letters, as elements have.

import { Bridge } from "../core/bridge";
import { h } from "./dom";

/**
 * Whose program stands for whom, by the exact name the system lists it under; the first that is there. `minds`: who can
 * answer (ui/who.ts), where a key for OpenAI, Google or OpenRouter means no program. `agents`: the page "Agents".
 */
export const PROGRAMS = {
  minds: { chatgpt: ["ChatGPT"], claude: ["Claude"], codex: ["Codex"], ollama: ["Ollama"], anthropic: ["Claude"] },
  agents: {
    claude: ["Claude"], codex: ["Codex"], cursor: ["Cursor", "Grok"], gemini: ["Gemini"], qwen: ["Qwen"], copilot: ["GitHub Copilot"],
    antigravity: ["Antigravity"], amp: ["Amp"], opencode: ["OpenCode"], "chatgpt-web": ["ChatGPT"],
    grok: ["Grok"], codebuddy: ["CodeBuddy"], zcode: ["ZCode"], kimi: ["Kimi"], goose: ["Goose"], qoder: ["Qoder"], kiro: ["Kiro"],
    devin: ["Devin"], droid: ["Factory"], minimax: ["MiniMax Code"], trae: ["Trae", "Trae CN"], kilo: [], mimo: [], pi: [], omp: [],
    dsh: [], hermes: [], cline: [], deepagents: [], vibe: [], commandcode: [], auggie: [], crush: [], junie: [],
  },
} as const;

/** The names of its file, where that isn't what it is called here. */
const FILES: Record<string, readonly string[]> = { anthropic: ["anthropic", "claude"], "chatgpt-web": ["chatgpt"] };

/** The addresses of the files, by their names: "openrouter", and for a dark ground "openrouter-dark". */
let files: Record<string, string> = {};
/** `found`: by where each lies (ui/marks.ts). */
export function marksAre(found: Record<string, string>): void {
  files = Object.fromEntries(Object.entries(found).map(([path, address]) => [path.replace(/^.*\/|\.\w+$/g, ""), address]));
}

/** By the program's name. Asked for once, and here for as long as the window is. */
let pictures: Record<string, string> | null = null;
let asking: Promise<void> | undefined;
const ask = () => (asking ??= Bridge.appPictures().then((all) => { pictures = all ?? {}; }));

/** Drawn together with what it stands on, not a moment later. `instead`: what is there if it can't be read. */
function image(kind: string, src: string, name: string, instead: string): HTMLElement {
  const img = h("img", { class: `app-mark ${kind}`, src, alt: name, decoding: "sync", draggable: "false" });
  img.addEventListener("error", () => img.replaceWith(instead));
  return img;
}

/** The file for this ground; both, where there is one for each (ui/who.css shows the right one). */
function logo(file: string, name: string, instead: string): HTMLElement[] {
  const [light, dark] = [files[file], files[`${file}-dark`]];
  if (light && dark) return [image("file on-light", light, name, instead), image("file on-dark", dark, name, instead)];
  const one = light ?? dark;
  return one ? [image("file", one, name, instead)] : [];
}

/** `name`: what a picture says for whoever doesn't see it. */
export function appMark(where: keyof typeof PROGRAMS, who: string, letters: string, name: string): Node[] {
  for (const file of FILES[who] ?? [who]) {
    const its = logo(file, name, letters);
    if (its.length) return its;
  }
  const programs = (PROGRAMS[where] as Record<string, readonly string[] | undefined>)[who] ?? [];
  const picture = () => {
    const src = programs.map((program) => pictures?.[program]).find(Boolean);
    return src ? image("program", src, name, letters) : null;
  };
  const text = document.createTextNode(letters);
  if (programs.length && !pictures) {
    void ask().then(() => {
      const now = picture();
      if (now) text.replaceWith(now);
    });
  }
  return [picture() ?? text];
}

/** "Continue with ChatGPT": the logo before the words, where there is a file of it. The words say its name. */
export function withLogo<T extends HTMLElement>(button: T): T {
  const its = logo("chatgpt", "", "");
  button.prepend(...its);
  button.classList.toggle("with-logo", its.length > 0);
  return button;
}
