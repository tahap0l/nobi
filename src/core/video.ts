// Links to videos that play in Nobi's own window (src-tauri/src/cinema.rs): which one a link is for, by its
// parts. Rust makes every address itself, of parts it has looked at once more.

/** A video by the parts of its link, as `Bridge.watchVideo` takes it. */
export interface Video {
  site: "youtube" | "vimeo" | "twitch";
  /** Its name with the site, or a channel's; none when only a list is meant. */
  id?: string;
  list?: string;
  /** What the link of a Vimeo video that isn't public has besides. */
  key?: string;
  channel?: true;
  /** Where it begins, in seconds. */
  at?: number;
}

/** "90", "90s", "1m30s", "1h2m3s"; 0 for anything else. */
function seconds(said: string | null | undefined): number {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(said ?? "");
  if (!m) return 0;
  const at = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return at <= 7 * 86_400 ? at : 0;
}

/** Twitch's own pages: no channel is called that. */
const NOT_A_CHANNEL = /^(?:directory|videos|settings|subscriptions|downloads|jobs|turbo|prime|search|store|wallet|drops|inventory|friends|following|login|signup|popout|team|dashboard|products|p|u|user)$/;

function youtube(url: URL, path: string[]): Video | null {
  const inPath = url.hostname === "youtu.be" ? path[0] : /^(?:shorts|live|embed|v)$/.test(path[0] ?? "") ? path[1] : undefined;
  const said = inPath ?? (path[0] === "watch" ? url.searchParams.get("v") : null) ?? "";
  const id = /^[\w-]{11}$/.test(said) ? said : undefined;
  // "Watch later" and the likes are somebody's own: nobody is signed in here.
  const list = /^(?!(?:WL|LL|LM)$)[\w-]{2,80}$/.exec(url.searchParams.get("list") ?? "")?.[0];
  if (!id && !(list && path[0] === "playlist")) return null;
  const q = url.searchParams;
  const at = seconds(q.get("t") ?? q.get("start") ?? q.get("time_continue") ?? /[#&]t=([\dhms]+)/.exec(url.hash)?.[1]);
  return { site: "youtube", ...(id && { id }), ...(list && { list }), ...(id && at && { at }) };
}

function vimeo(url: URL, path: string[]): Video | null {
  // vimeo.com/1, /1/key, /channels/name/1, /groups/name/videos/1, /showcase/1/video/2, player.vimeo.com/video/1
  const show = /^(?:album|showcase)$/.test(path[0] ?? "") ? path.indexOf("video") : -1;
  const first = show > 0 ? show + 1 : path.findIndex((part) => /^\d{1,20}$/.test(part));
  const id = path[first];
  if (!id || !/^\d{1,20}$/.test(id) || (/^(?:album|showcase|user|ondemand)$/.test(path[0]) && show < 0)) return null;
  const key = /^[\da-z]{6,40}$/i.exec(url.searchParams.get("h") ?? path[first + 1] ?? "")?.[0];
  const at = seconds(/[#&]t=([\dhms]+)/.exec(url.hash)?.[1]);
  return { site: "vimeo", id, ...(key && { key }), ...(at && { at }) };
}

function twitch(url: URL, path: string[]): Video | null {
  const q = url.searchParams;
  const player = url.hostname === "player.twitch.tv";
  // twitch.tv/videos/1, /name/v/1, /name/video/1, player.twitch.tv/?video=v1
  const id = /^v?(\d{1,20})$/.exec((player ? q.get("video") : path[0] === "videos" ? path[1] : /^v(?:ideo)?$/.test(path[1] ?? "") ? path[2] : "") ?? "")?.[1];
  const at = seconds(q.get("t") ?? q.get("time"));
  if (id) return { site: "twitch", id, ...(at && { at }) };
  const name = (player ? q.get("channel") : path.length === 1 ? path[0] : "")?.toLowerCase() ?? "";
  return /^\w{3,25}$/.test(name) && !NOT_A_CHANNEL.test(name) ? { site: "twitch", id: name, channel: true } : null;
}

const SITES: [RegExp, (url: URL, path: string[]) => Video | null][] = [
  [/^(?:(?:www|m|music|gaming)\.)?youtube\.com$|^(?:www\.)?youtube-nocookie\.com$|^youtu\.be$/, youtube],
  [/^(?:(?:www|player)\.)?vimeo\.com$/, vimeo],
  [/^(?:(?:www|m|go|player)\.)?twitch\.tv$/, twitch],
];

/** The video `link` is for; null when it is for none, or for one that has to be watched on its own site. */
export function videoIn(link: string): Video | null {
  const text = link.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const path = url.pathname.split("/").filter(Boolean);
  return SITES.find(([host]) => host.test(url.hostname))?.[1](url, path) ?? null;
}

/** An address of a page, typed or pasted; null for other words. */
export function pageIn(text: string): string | null {
  const said = text.trim();
  if (!/^(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/iu.test(said)) return null;
  return /^https?:/i.test(said) ? said : `https://${said}`;
}
