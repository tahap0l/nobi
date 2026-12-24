// The files in src/assets/marks, found as Nobi is built: whoever puts one there or takes one away changes no code.
// Imported by the windows that show them (settings/main.ts, talk/main.ts).

import { marksAre } from "./app-mark";

// Within the page, not fetched beside it: a mark is there with what it stands on.
marksAre(import.meta.glob<string>("../assets/marks/*.{svg,png}", { eager: true, query: "?inline", import: "default" }));
