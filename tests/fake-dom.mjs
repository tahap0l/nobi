// A small stand-in for the browser's DOM, so the island's card builders (src/ui/
// dom.ts `h()`, the plan and the question form) run under Node's test runner
// with no extra package. Import it before the module under test. Not a DOM: no
// parsing of markup (there is none to parse: the island builds every node), no
// layout, no event bubbling — `fire()` calls an element's own listeners.

class FakeNode {
  constructor() {
    this.childNodes = [];
    this.parentNode = null;
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  appendChild(node) {
    if (node instanceof FakeFragment) {
      for (const child of [...node.childNodes]) this.appendChild(child);
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  append(...nodes) {
    for (const n of nodes) this.appendChild(typeof n === "string" ? new FakeText(n) : n);
  }
  prepend(...nodes) {
    const rest = this.childNodes;
    this.childNodes = [];
    this.append(...nodes);
    this.childNodes.push(...rest);
  }
  insertBefore(node, next) {
    this.appendChild(node);
    if (next) {
      this.childNodes.pop();
      this.childNodes.splice(this.childNodes.indexOf(next), 0, node);
    }
    return node;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  replaceChildren(...nodes) {
    this.textContent = "";
    this.append(...nodes);
  }
  get isConnected() {
    let at = this;
    while (at.parentNode) at = at.parentNode;
    return at === document.documentElement;
  }
  contains(node) {
    for (let at = node; at; at = at.parentNode) if (at === this) return true;
    return false;
  }
  removeChild(node) {
    const at = this.childNodes.indexOf(node);
    if (at >= 0) this.childNodes.splice(at, 1);
    node.parentNode = null;
    return node;
  }
  replaceWith(...nodes) {
    const parent = this.parentNode;
    if (!parent) return;
    const holder = new FakeFragment();
    holder.append(...nodes);
    const kids = [...holder.childNodes];
    for (const k of kids) k.parentNode = parent;
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1, ...kids);
    this.parentNode = null;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(value) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    if (value !== "" && value != null) this.appendChild(new FakeText(String(value)));
  }
}

class FakeText extends FakeNode {
  constructor(data) {
    super();
    this.data = data;
    this.nodeType = 3;
  }
  get textContent() {
    return this.data;
  }
  set textContent(value) {
    this.data = String(value);
  }
}

class FakeFragment extends FakeNode {
  constructor() {
    super();
    this.nodeType = 11;
  }
}

class FakeElement extends FakeNode {
  constructor(tag) {
    super();
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.style = Object.defineProperties({}, {
      setProperty: { value(name, value) { this[name] = value; } },
      cssText: {
        set(text) {
          for (const name of Object.keys(this)) delete this[name];
          for (const [, name, value] of text.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) this[name.startsWith("--") ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value.trim();
        },
      },
    });
    this.listeners = new Map();
    this.value = "";
    const el = this;
    const data = (key) => `data-${String(key).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    this.dataset = new Proxy(
      {},
      {
        get: (_, key) => el.getAttribute(data(key)) ?? undefined,
        set: (_, key, value) => {
          el.setAttribute(data(key), value);
          return true;
        },
        deleteProperty: (_, key) => {
          el.removeAttribute(data(key));
          return true;
        },
      },
    );
    this.classList = {
      contains: (name) => el.className.split(/\s+/).includes(name),
      add: (name) => {
        if (!el.classList.contains(name)) el.className = `${el.className} ${name}`.trim();
      },
      remove: (name) => {
        el.className = el.className
          .split(/\s+/)
          .filter((c) => c && c !== name)
          .join(" ");
      },
      toggle: (name, force) => {
        const on = force ?? !el.classList.contains(name);
        if (on) el.classList.add(name);
        else el.classList.remove(name);
        return on;
      },
    };
  }
  get className() {
    return this.attributes.get("class") ?? "";
  }
  set className(value) {
    this.attributes.set("class", String(value));
  }
  get hidden() {
    return this.attributes.has("hidden");
  }
  set hidden(value) {
    if (value) this.attributes.set("hidden", "");
    else this.attributes.delete("hidden");
  }
  get disabled() {
    return this.attributes.has("disabled");
  }
  set disabled(value) {
    if (value) this.attributes.set("disabled", "");
    else this.attributes.delete("disabled");
  }
  get parentElement() {
    return this.parentNode instanceof FakeElement ? this.parentNode : null;
  }
  get children() {
    return this.childNodes.filter((c) => c instanceof FakeElement);
  }
  get firstElementChild() {
    return this.children[0] ?? null;
  }
  get lastElementChild() {
    return this.children.at(-1) ?? null;
  }
  get childElementCount() {
    return this.children.length;
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  hasAttribute(name) {
    return this.attributes.has(name);
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  toggleAttribute(name, force = !this.hasAttribute(name)) {
    if (force) this.setAttribute(name, "");
    else this.removeAttribute(name);
    return force;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  focus() {}
  scrollIntoView() {}
  /** An event of the page's own making reaches whoever listens on this element. */
  dispatchEvent(event) {
    for (const fn of this.listeners.get(event.type) ?? []) fn({ type: event.type, target: this, preventDefault() {} });
    return true;
  }
  /** A text box's cursor: where the page last put it, else at the end of what stands in it. */
  setSelectionRange(from, to) {
    [this.selectionStart, this.selectionEnd] = [from, to];
  }
  /** Nothing to paint on, as in a browser that has run out of it. */
  getContext() {
    return null;
  }
  /** Every element below this one, depth first. */
  *descendants() {
    for (const c of this.children) {
      yield c;
      yield* c.descendants();
    }
  }
  /** The elements below this one with `name` among their classes. */
  byClass(name) {
    return [...this.descendants()].filter((e) => e.classList.contains(name));
  }
  /** The elements below this one with this tag. */
  byTag(tag) {
    return [...this.descendants()].filter((e) => e.tagName === tag.toUpperCase());
  }
  /** By the name of a tag, and by nothing else. */
  querySelectorAll(tag) {
    return this.byTag(tag);
  }
}

globalThis.document = {
  documentElement: new FakeElement("html"),
  createElement: (tag) => new FakeElement(tag),
  createElementNS: (_ns, tag) => new FakeElement(tag),
  createTextNode: (text) => new FakeText(String(text)),
  createDocumentFragment: () => new FakeFragment(),
};

/** Calls the listeners `el` has for `type`, with a bare event. */
export function fire(el, type, init = {}) {
  const event = { type, target: el, preventDefault() {}, ...init };
  for (const fn of el.listeners.get(type) ?? []) fn(event);
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const VOID = new Set(["BR", "HR", "INPUT", "IMG"]);

/** Markup for `node`, to compare what two builds made. Attributes in the order they were set. */
export function html(node) {
  if (node instanceof FakeText) return escape(node.data);
  if (node instanceof FakeFragment) return node.childNodes.map(html).join("");
  const tag = node.tagName.toLowerCase();
  let attrs = "";
  for (const [k, v] of node.attributes) attrs += ` ${k}="${escape(v).replace(/"/g, "&quot;")}"`;
  const style = Object.entries(node.style)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v}`)
    .join("; ");
  if (style) attrs += ` style="${escape(style)}"`;
  if (VOID.has(node.tagName)) return `<${tag}${attrs}>`;
  return `<${tag}${attrs}>${node.childNodes.map(html).join("")}</${tag}>`;
}
