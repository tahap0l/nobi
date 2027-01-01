// `talk.html?sends`: three agents and three projects to send the mascot off for, without a computer that has them.
// `&sends=plain`: the projects are no repositories; `&sends=fails`: no terminal opens.

import { Bridge } from "../core/bridge";
import type { SendSession } from "../core/enclosed";
import type { Sends } from "../core/send-off";
import { ofRust as L } from "../i18n/of-rust";

export function pretendSends(how: string): Sends {
  Bridge.launchPlace = async (folder) => (how === "plain" ? null : { home: folder, from: "main", changes: 0, settings: [], left: [] });
  Bridge.launchNote = async (wish) => {
    await new Promise((done) => window.setTimeout(done, 700));
    if (how === "fails") throw new Error(L("Terminal açılamadı.", "The terminal couldn't be opened."));
    return { tree: wish.tree ? L("giris-testi", "login-test") : null };
  };
  return {
    agents: [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }, { id: "gemini", name: "Gemini CLI" }],
    last: "claude",
    places: ["shop-web", "blog", "nobi"].map((name) => ({ folder: `/home/ada/${name}`, name })),
    habits: [],
  };
}

/** And three that run, for a picture. */
export function pretendSessions(how: string): SendSession[] {
  Bridge.sessionGiven = async () => how !== "fails";
  return [{ id: "a", name: "shop-web", agent: "Claude Code" }, { id: "b", name: "api", agent: "Codex" }, { id: "c", name: L("blog · yazı-tipi", "blog · fonts"), agent: "Claude Code" }];
}
