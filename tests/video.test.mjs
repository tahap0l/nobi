// Which video a link is for (src/core/video.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { videoIn, pageIn } = await import("../src/core/video.ts");

const YT = { site: "youtube", id: "jNQXAC9IVRw" };
const LINKS = [
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw", YT],
  ["youtube.com/watch?v=jNQXAC9IVRw", YT],
  ["  https://m.youtube.com/watch?app=desktop&v=jNQXAC9IVRw&feature=share ", YT],
  ["https://music.youtube.com/watch?v=jNQXAC9IVRw&si=abc", YT],
  ["https://youtu.be/jNQXAC9IVRw?si=mNsd-_4", YT],
  ["https://youtu.be/jNQXAC9IVRw?t=90", { ...YT, at: 90 }],
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw&t=1h2m3s", { ...YT, at: 3723 }],
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw#t=1m5s", { ...YT, at: 65 }],
  ["https://www.youtube.com/shorts/jNQXAC9IVRw?feature=share", YT],
  ["https://www.youtube.com/live/jNQXAC9IVRw", YT],
  ["https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?start=12", { ...YT, at: 12 }],
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PLabc_1-2&index=3", { ...YT, list: "PLabc_1-2" }],
  ["https://www.youtube.com/playlist?list=PLabc_1-2", { site: "youtube", list: "PLabc_1-2" }],
  // Somebody's own lists: the video is there for everybody, the list isn't.
  ["https://www.youtube.com/watch?v=jNQXAC9IVRw&list=WL&index=1", YT],
  ["https://www.youtube.com/playlist?list=WL", null],
  ["https://www.youtube.com/", null],
  ["https://www.youtube.com/@somebody", null],
  ["https://www.youtube.com/watch?v=short", null],
  ["https://www.youtube.com/results?search_query=owls&list=PLabc", null],
  ["https://youtube.com.evil.example/watch?v=jNQXAC9IVRw", null],
  ["https://notyoutube.com/watch?v=jNQXAC9IVRw", null],

  ["https://vimeo.com/76979871", { site: "vimeo", id: "76979871" }],
  ["https://vimeo.com/76979871/8272103f6e#t=1m2s", { site: "vimeo", id: "76979871", key: "8272103f6e", at: 62 }],
  ["https://player.vimeo.com/video/76979871?h=8272103f6e&autoplay=1", { site: "vimeo", id: "76979871", key: "8272103f6e" }],
  ["https://vimeo.com/channels/staffpicks/76979871", { site: "vimeo", id: "76979871" }],
  ["https://vimeo.com/groups/owls/videos/76979871", { site: "vimeo", id: "76979871" }],
  ["https://vimeo.com/showcase/123/video/76979871", { site: "vimeo", id: "76979871" }],
  ["https://vimeo.com/showcase/123", null],
  ["https://vimeo.com/user/123", null],
  ["https://vimeo.com/features", null],

  ["https://www.twitch.tv/Some_Body", { site: "twitch", id: "some_body", channel: true }],
  ["twitch.tv/videos/1234567890?t=1h2m3s", { site: "twitch", id: "1234567890", at: 3723 }],
  ["https://www.twitch.tv/somebody/v/1234567890", { site: "twitch", id: "1234567890" }],
  ["https://player.twitch.tv/?channel=somebody&parent=x.example", { site: "twitch", id: "somebody", channel: true }],
  ["https://player.twitch.tv/?video=v1234567890&parent=x.example", { site: "twitch", id: "1234567890" }],
  ["https://www.twitch.tv/directory", null],
  ["https://www.twitch.tv/somebody/clip/FunnyOwl-abc", null],
  ["https://clips.twitch.tv/FunnyOwl-abc", null],

  ["https://example.com/watch?v=jNQXAC9IVRw", null],
  ["youtube", null], ["", null], ["watch the oven", null], ["javascript:alert(1)", null], ["file:///etc/passwd", null],
];

test("a link says which video it is for", () => {
  for (const [link, want] of LINKS) assert.deepEqual(videoIn(link), want, link);
});

test("a page is told from words", () => {
  assert.equal(pageIn(" example.com/a?b=c "), "https://example.com/a?b=c");
  assert.equal(pageIn("http://example.com"), "http://example.com");
  for (const words of ["", "owls", "watch owls now", "3.5", "https://", "a.b c"]) assert.equal(pageIn(words), null, words);
});
