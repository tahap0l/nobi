// The pages an answer rests on, as small links under it: whoever has searched the web for it wants them seen.

import { Bridge, type Source } from "../core/bridge";
import { h } from "../ui/dom";

/** What stands on a link: the site; on the way to Google's own search, what was looked for there. */
export function siteOf({ title, url }: Source): string {
  let at: URL;
  try {
    at = new URL(url);
  } catch {
    return title || url;
  }
  const isSearch = at.hostname === "www.google.com" && at.pathname === "/search";
  // Google sends its pages by an address of its own, and says in the title whose they are.
  const isSite = /^[\w-]+(\.[\w-]+)+$/.test(title);
  return title && (isSearch || isSite) ? title : at.hostname.replace(/^www\./, "");
}

export function sourcesRow(sources: readonly Source[]): HTMLElement | null {
  if (!sources.length) return null;
  return h("div", { class: "sources" }, ...sources.map((source) => {
    const el = h("button", { type: "button", class: "source", title: source.title || source.url, text: siteOf(source) });
    el.addEventListener("click", () => void Bridge.openSite(source.url));
    return el;
  }));
}
