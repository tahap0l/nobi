// For the pictures and the preview: what lies in the box on a session's page, without the app. `?demo=session&files` lays
// two pictures and a file there; with `&look=<one|two|permission|refused>` the + there has a pretend screen to show, or two.

import { Bridge, IslandBridge } from "../core/bridge";
import type { Enclosed } from "../core/enclosed";
import type { Look } from "../core/look";
import { desktop } from "../talk/look-demo";
import { lies } from "./enclosed";

const bytesOf = (base64: string): ArrayBuffer => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;

/** A page of a shop on a telephone: higher than it is wide. */
function phone(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [590, 1278];
  const ctx = canvas.getContext("2d")!;
  const box = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  box("#f6f4ef", 0, 0, 590, 1278);
  box("#1d4d4f", 0, 0, 590, 110);
  for (let i = 0; i < 6; i++) {
    box(["#d9b98c", "#8fb0a9", "#c98f7a", "#a9b6d3", "#d2c27b", "#b79bc4"][i], 30 + (i % 2) * 275, 150 + Math.floor(i / 2) * 350, 255, 240);
    box("#3a3a38", 30 + (i % 2) * 275, 405 + Math.floor(i / 2) * 350, 180, 16);
    box("#9b978c", 30 + (i % 2) * 275, 434 + Math.floor(i / 2) * 350, 90, 14);
  }
  return new Promise((done) => canvas.toBlob((blob) => done(blob!)));
}

export async function lays(params: URLSearchParams): Promise<void> {
  const all: (Enclosed & { of: string; bytes?: ArrayBuffer })[] = [];
  let count = 0;
  const say = (of: string) => lies(of, all.filter((one) => one.of === of).map(({ id, name, what }) => ({ id, name, what })));
  const put = (of: string, name: string, what: Enclosed["what"], bytes?: ArrayBuffer) => {
    const id = `demo-${++count}`;
    all.push({ id, name, what, of, bytes });
    say(of);
    return id;
  };
  const without = (id: string) => void all.splice(all.findIndex((one) => one.id === id), 1);
  IslandBridge.sessionFiles = async (session) => (session ? all.filter((one) => one.of === session) : null);
  IslandBridge.sessionFilesPick = async (session) => (put(session, "plan.md", "file"), null);
  IslandBridge.sessionFilesPaste = async (session, name = "picture.png", base64) => (base64 ? { id: put(session, name, "picture", bytesOf(base64)) } : null);
  IslandBridge.sessionFilesDrop = async (session, id) => (without(id), say(session), null);
  IslandBridge.sessionFilesMark = async (session, id, base64) => {
    const at = all.findIndex((one) => one.id === id);
    all[at] = { ...all[at], id: `demo-${++count}`, bytes: bytesOf(base64) };
    say(session);
    return all[at].id;
  };
  IslandBridge.sessionFilesPicture = async (_, id) => {
    const bytes = all.find((one) => one.id === id)?.bytes;
    if (!bytes) throw "gone";
    return bytes;
  };
  IslandBridge.sessionTell = async (_, __, files) => (files?.forEach(without), { way: "queued", id: ++count });
  const how = params.get("look");
  const trouble = how === "permission" || how === "refused" ? how : null;
  const island = () => (window as unknown as { nobi?: { island: { looked(news: Look): void } } }).nobi?.island;
  Bridge.lookPicture = async () => (await desktop()).arrayBuffer();
  IslandBridge.sessionLook = async (display = 0) => {
    window.setTimeout(() => island()?.looked({ id: 1, trouble, size: [1920, 1080], display, displays: how === "two" ? 2 : 1, pointer: null, points: false }), 60);
    return true;
  };
  if (params.has("files")) {
    put("a", "screenshot-marked.png", "picture", await (await desktop()).arrayBuffer());
    put("a", "IMG_2041.png", "picture", await (await phone()).arrayBuffer());
    put("a", "kargo-kuralları.pdf", "file");
  }
}
