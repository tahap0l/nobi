// What whole views and pages ask of a browser beyond fake-dom.mjs, with nothing behind it: no layout, no frames, no
// keys. Import it before them.

import "./fake-dom.mjs";

globalThis.CSS ??= { escape: String };
globalThis.location ??= { search: "", protocol: "http:" };
globalThis.addEventListener ??= () => {};
globalThis.requestAnimationFrame ??= () => 0;
globalThis.cancelAnimationFrame ??= () => {};
globalThis.getComputedStyle ??= () => ({});
document.querySelector ??= () => null;
document.addEventListener ??= () => {};
document.removeEventListener ??= () => {};
globalThis.HTMLElement ??= document.documentElement.constructor;
HTMLElement.prototype.closest ??= () => null;
HTMLElement.prototype.getBoundingClientRect ??= () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
