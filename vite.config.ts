import { build as viteBuild, defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Five pages: the island, the settings window, the desktop mascot, its bubble and the ring it points with. Sounds are synthesised at
// runtime (src/core/sound.ts), so there are no audio assets to ship.
const root = import.meta.dirname;
const websiteRoot = resolve(root, "website");
const websiteBase = process.env.NOBI_WEBSITE_BASE ?? "/";
/** The app's mascot engine (src/baykus), bundled for the website's pages. */
const MASCOT_ENGINE = "mascot-engine.js";

/**
 * What the website takes from the app as it is, by the name its pages ask for:
 * the two tones (src/tones.css, less its font imports: the pages name the font
 * files below in styles.css), the letters, with their licence, and the icon.
 * Screenshots are WebP files in website/public/shots/, and the link-preview
 * image is website/public/social.jpg.
 */
const font = (family: string, name: string) => resolve(root, `node_modules/@fontsource-variable/${family}/${name}`);
const FROM_APP: Record<string, () => string | Buffer> = {
  "tones.css": () => readFileSync(resolve(root, "src/tones.css"), "utf8").replace(/^@import .*\n/gm, ""),
  "assets/owl.png": () => readFileSync(resolve(root, "src-tauri/icons/128x128.png")),
  "assets/owl-32.png": () => readFileSync(resolve(root, "src-tauri/icons/32x32.png")),
  ...Object.fromEntries(["onest", "geologica", "jetbrains-mono"].flatMap((family) => [
    ...["latin", "latin-ext"].map((set) => [
      `assets/fonts/${family}-${set}.woff2`, () => readFileSync(font(family, `files/${family}-${set}-wght-normal.woff2`)),
    ]),
    [`assets/fonts/${family}-license.txt`, () => readFileSync(font(family, "LICENSE"), "utf8")],
  ])),
};
const MIME: Record<string, string> = { css: "text/css", png: "image/png", woff2: "font/woff2", txt: "text/plain" };

export default defineConfig(process.env.CF_PAGES === "1" ? {
  root: websiteRoot,
  // Its own, so that the app's dev server can run next to this one.
  cacheDir: resolve(root, "node_modules/.vite-website"),
  plugins: [{
    name: "nobi-website",
    // The dev server has none of the built files: the engine is its source
    // there, and what comes from the app is read as it is asked for.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? "").replace(/^\/|\?.*$/g, "");
        if (name === MASCOT_ENGINE) req.url = `/${MASCOT_ENGINE.replace(".js", ".ts")}`;
        if (!Object.hasOwn(FROM_APP, name)) return next();
        res.setHeader("Content-Type", MIME[name.slice(name.lastIndexOf(".") + 1)]);
        res.end(FROM_APP[name]());
      });
    },
    generateBundle(_, bundle) {
      // The pages are plain HTML with scripts from public/; the only bundle is the mascot engine.
      for (const key of Object.keys(bundle)) if (key !== MASCOT_ENGINE) delete bundle[key];
      for (const name of ["index.html", "privacy.html", "code-signing.html", "404.html", "demo/index.html"]) {
        const input = name.startsWith("demo/") ? `public/${name}` : name;
        const html = readFileSync(resolve(websiteRoot, input), "utf8");
        const source = html.replace(/\b(href|src|content)="\/(?!\/)/g, (_, attr) => `${attr}="${websiteBase}`);
        this.emitFile({ type: "asset", fileName: name, source });
      }
      for (const [fileName, read] of Object.entries(FROM_APP)) this.emitFile({ type: "asset", fileName, source: read() });
    },
    // The live demo is the app's real island, built a second time into
    // dist/island/ with VITE_WEB_DEMO so its browser-only scenarios stay in.
    async closeBundle() {
      await viteBuild({
        configFile: false,
        root,
        base: `${websiteBase}island/`,
        logLevel: "warn",
        define: { "import.meta.env.VITE_WEB_DEMO": JSON.stringify("1") },
        build: {
          outDir: resolve(root, "dist/island"),
          emptyOutDir: true,
          target: "es2022",
          sourcemap: false,
          rolldownOptions: { input: resolve(root, "index.html") },
        },
      });
    },
  }],
  build: {
    outDir: resolve(root, "dist"),
    emptyOutDir: true,
    rolldownOptions: {
      input: resolve(websiteRoot, "mascot-engine.ts"),
      output: { entryFileNames: MASCOT_ENGINE },
    },
  },
} : {
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
    // Cargo holds DLLs in target/ open while it builds; watching them crashes
    // the dev server with EBUSY. Nothing the front end needs lives there.
    watch: { ignored: ["**/target/**", "**/src-tauri/**", "**/hook/**", "**/release/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    // Windows runs the pages in WebView2 (evergreen Chromium); macOS in the
    // system WKWebView, which on macOS 11 — the oldest release the app supports
    // (tauri.macos.conf.json) — is Safari 14. Tauri says which one it builds for;
    // anything else gets the stricter target.
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome110" : "safari14",
    sourcemap: false,
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        island: resolve(root, "index.html"),
        settings: resolve(root, "settings.html"),
        buddy: resolve(root, "buddy.html"),
        talk: resolve(root, "talk.html"),
        ring: resolve(root, "ring.html"),
      },
    },
  },
});
