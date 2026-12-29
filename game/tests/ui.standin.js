// A small page for the interface's own components in plain Node: enough of the DOM for ui/dom.js and the panels, nothing that is drawn. Used by ui.*.test.js.
class FakeNode {}
class FakeText extends FakeNode {
  constructor(text) { super(); this.nodeType = 3; this.data = String(text); }
  get textContent() { return this.data; }
}
export class FakeElement extends FakeNode {
  constructor(tag) {
    super();
    Object.assign(this, { nodeType: 1, tagName: tag, childNodes: [], attributes: {}, dataset: {}, listeners: {}, hidden: false, disabled: false, type: '', title: '', parentNode: null, scrollTop: 0, tabIndex: 0 });
    this.style = { setProperty: (k, v) => { this.style[k] = v; } };
    const set = this.classes = new Set();
    this.classList = { add: (...c) => c.forEach((x) => set.add(x)), remove: (...c) => c.forEach((x) => set.delete(x)), contains: (c) => set.has(c),
      toggle: (c, on = !set.has(c)) => { if (on) set.add(c); else set.delete(c); return on; } };
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get isConnected() { return this === globalThis.document?.documentElement || !!this.parentNode?.isConnected; }
  get childElementCount() { return this.children.length; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get offsetWidth() { return 0; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [String(v)])); }
  put(child, at) { const n = child instanceof FakeNode ? child : new FakeText(child); n.remove?.(); n.parentNode = this; this.childNodes.splice(at, 0, n); return n; }
  appendChild(c) { return this.put(c, this.childNodes.length); }
  append(...list) { for (const c of list) this.appendChild(c); }
  prepend(...list) { list.reverse().forEach((c) => this.put(c, 0)); }
  insertBefore(c, ref) { c.remove?.(); return this.put(c, ref ? this.childNodes.indexOf(ref) : this.childNodes.length); }
  removeChild(c) { this.childNodes = this.childNodes.filter((x) => x !== c); c.parentNode = null; return c; }
  remove() { this.parentNode?.removeChild(this); }
  replaceChildren(...list) { this.childNodes = []; this.append(...list); }
  replaceWith(n) { const p = this.parentNode; const at = p.childNodes.indexOf(this); this.remove(); p.put(n, at); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  querySelectorAll(sel) { return find(this, sel.slice(1)); } // a single class is all the cards ask for
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click() { if (!this.disabled) for (const fn of this.listeners.click || []) fn({}); }
}

/** What of `n` has the class `cls`, `n` itself too. */
export const find = (n, cls) => (n.classes?.has(cls) ? [n] : []).concat(...(n.childNodes || []).map((c) => find(c, cls)));

/** What a player can read: the words of everything that is not hidden, a space between two elements. */
export const words = (n) => (n.nodeType === 3 ? n.data : n.hidden ? '' : n.childNodes.map(words).join(' ')).replace(/\s+/g, ' ').trim();

const real = { document: globalThis.document, Node: globalThis.Node, window: globalThis.window, MutationObserver: globalThis.MutationObserver };

/** Puts the page in place. Returns `watchers`: what the panels asked to be told of, so that a test can say "now it is shown". */
export function putPage() {
  const watchers = [];
  globalThis.Node = FakeNode;
  globalThis.document = { documentElement: new FakeElement('html'), createElement: (t) => new FakeElement(t), createElementNS: (_n, t) => new FakeElement(t), createTextNode: (t) => new FakeText(t), addEventListener() {} };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.MutationObserver = class { constructor(fn) { watchers.push(fn); } observe() {} disconnect() {} };
  return watchers;
}
export const takePageAway = () => { Object.assign(globalThis, real); };
