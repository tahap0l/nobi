---
name: verify
description: Check a change to Nobi by running it and trying to break it. Use before shipping any change to what the app does or shows, but not for docs alone.
---

1. Fast checks: `npx tsc --noEmit`, `npm run -s check:invisible`, `npm run -s check:dom`,
   `npm run -s test:ts 2>&1 | tail -n 12`. If `src-tauri/`, `hook/`, `ears/`, a command wrapper or
   `tests/fixtures/` changed, also `npm test 2>&1 | tail -n 40`; where it can't build, leave it to CI
   and say so.
2. Look at it: `npx vite --port 1420 --strictPort`, then `/?demo=<scenario>&lang=tr` (scenarios are in
   CLAUDE.md) or `/settings.html?tab=<id>&lang=tr`. For a picture, set `NOBI_OUT=release/verify` or the
   README's images are overwritten:
   `NOBI_EDGE=<path to Chrome or Edge> NOBI_OUT=release/verify NOBI_FORMAT=png node scripts/screenshots.mjs tr night critical`
3. Try to break it: a very long command, two requests at once (`batch`), nothing to show (`empty`),
   light and dark, Turkish and German, a second click, Esc, the app closed (the agent must never wait).
4. Say what you ran, what it showed and what you did not check. If something failed, give the error.
