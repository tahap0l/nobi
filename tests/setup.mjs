// Loaded before every front-end test file (`npm run test:ts`, see package.json).
//
// Node 22.18 and newer run TypeScript by stripping its types, so the tests
// import the real sources from src/ with no build step and no extra packages.
// This file only supplies what Vite and the webview normally would:
//
// - the sources import each other without an extension (`./core`), which Vite
//   resolves; Node needs the `.ts`, so a relative import without one gets it;
// - a language's file is imported as Vite reads it (`import("./de.json")`),
//   while Node wants to be told that it is JSON;
// - a picture is imported for its address, as Vite gives it;
// - a style sheet is imported for its effect, and has none here;
// - Vite's switches (`import.meta.env`) are there, and none of them is set;
// - the island reaches its timers through `window`, which is the global object
//   here.
//
// The modules that start a window as they load (its main.ts) can't be imported:
// test those they use instead.

import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const ours = context.parentURL?.startsWith("file:") && !context.parentURL.includes("/node_modules/");
    if (ours && /^\.\.?\//.test(specifier) && !/\.(?:[cm]?[jt]s|json|css|png)$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
    if (url.endsWith(".png")) return { format: "module", source: `export default ${JSON.stringify(url)};`, shortCircuit: true };
    const loaded = nextLoad(url, url.endsWith(".json") ? { ...context, importAttributes: { type: "json" } } : context);
    // On the first line, so that every line keeps its number.
    if (/\/src\/[^?]*\.ts$/.test(url)) return { ...loaded, source: `import.meta.env ??= {};${loaded.source}` };
    return loaded;
  },
});

globalThis.window ??= globalThis;
