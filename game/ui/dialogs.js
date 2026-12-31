// Dialog manager (DESIGN §7.5a): every panel that takes over the screen (Settings, War Council, Realm, the welcome-back card, the controls card, confirmations,
// the results card) behaves the same way for a keyboard and a screen reader. Browser only; no game-logic imports.
//
//   * focus MOVES IN when it opens (the least destructive button, or what the dialog names with `data-autofocus`) and is RESTORED to the opener on close
//     (an opener that the mouse pressed is left as every such press leaves a button, without it: `openedBy`);
//   * everything behind it is `inert` (the canvas, the rest of the UI): not focusable, not clickable, not in the accessibility tree;
//   * Tab is TRAPPED inside the topmost dialog; Escape closes the topmost one only (one handler per layer, topmost first), also on the title screen,
//     where the map's own input is switched off;
//   * it carries `role="dialog"`, `aria-modal` and `aria-labelledby` (its heading);
//   * while ANY dialog is open `<html data-dialog>` is set, so shortcuts (input/pointer.js, ui/battleHud.js) stand down, and subscribers (the battle scene)
//     hear the count: a battle pauses itself while a dialog is open and resumes when the last one closes;
//   * a press beside it goes nowhere, unless the dialog says what it does (`beside`: the map's panels close);
//   * one that comes up by itself (`byItself`) takes no press that was on its way: the last tap of a battle never presses "Retry" on the card after it, and an
//     Escape meant for the map never skips the ending.
//
// Panels that the scenes show and hide with `el.hidden` register once with `watchDialog(el, opts)`; popups that are built and destroyed (createModal) call
// `openDialog` / `closeDialog`. Elements marked `data-keep-live` (the toasts) are never made inert, so they are still announced.

import { cameUp, isStaleKey } from './press.js';

/** Tab, with Shift or without: Safari's engine on Linux calls the key "Unidentified" when Shift is held. */
export const isTab = (e) => e.key === 'Tab' || e.code === 'Tab';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** @type {Array<{ el: HTMLElement, opts: DialogOptions, opener: HTMLElement|null, byMouse?: boolean }>} */
const stack = [];
const inerted = new Set();
const subscribers = new Set();
let uid = 0;

/**
 * @typedef {Object} DialogOptions
 * @property {HTMLElement} [labelEl]     the element that gets role / aria-modal / aria-labelledby (default: the dialog element itself)
 * @property {HTMLElement} [titleEl]     the heading that names it (default: the first h1-h3 inside)
 * @property {string} [label]            a plain aria-label when there is no heading
 * @property {HTMLElement|string|((el: HTMLElement) => HTMLElement|null)} [initialFocus]
 * @property {(() => void)|null} [onEscape]   what Escape does (default: close this dialog); null = Escape does nothing here
 * @property {() => ((x: number, y: number) => void)|null} [beside]   asked when it comes to lie on top: what a press beside it does, by its place (null: nothing)
 * @property {boolean} [byItself]        it comes up by itself, over whatever the player is doing (ui/press.js `cameUp`); a panel somebody opens answers at once
 */

const shown = (e) => e.getClientRects().length > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';

/** The focusable, visible controls inside `root`, in DOM order. */
export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((e) => shown(e) && !e.closest('[inert]'));
}

function ensureId(e, prefix) {
  if (!e.id) { uid += 1; e.id = `${prefix}-${uid}`; }
  return e.id;
}

function describe(entry) {
  const target = entry.opts.labelEl || entry.el;
  if (!target.getAttribute('role')) target.setAttribute('role', 'dialog');
  target.setAttribute('aria-modal', 'true');
  const title = entry.opts.titleEl || entry.el.querySelector('h1, h2, h3, .modal-title');
  if (title) target.setAttribute('aria-labelledby', ensureId(title, 'dialog-title'));
  else if (entry.opts.label) target.setAttribute('aria-label', entry.opts.label);
  if (!entry.el.hasAttribute('tabindex')) entry.el.setAttribute('tabindex', '-1');
}

/** Everything that is not the topmost dialog (or one of its ancestors) becomes inert; the toasts stay live. */
function sync() {
  for (const e of inerted) e.removeAttribute('inert');
  inerted.clear();
  const top = stack[stack.length - 1];
  document.documentElement.toggleAttribute('data-dialog', !!top);
  layBeside(top);
  if (!top) return;
  let node = top.el;
  while (node && node !== document.body && node.parentElement) {
    for (const sib of node.parentElement.children) {
      if (sib === node || sib.hasAttribute('data-keep-live') || sib.hasAttribute('inert')) continue;
      if (['SCRIPT', 'STYLE', 'LINK', 'META'].includes(sib.tagName)) continue;
      sib.setAttribute('inert', '');
      inerted.add(sib);
    }
    node = node.parentElement;
  }
}

// What catches a press beside the topmost dialog. Everything behind that is inert, and an iPhone makes no click at all of a tap on nothing: so a sheet of glass
// lies right under the dialog, over all the rest.
let glass = null;
function layBeside(top) {
  const does = top && top.opts.beside ? top.opts.beside() : null;
  if (!does) { if (glass) glass.remove(); return; }
  if (!glass) {
    glass = document.createElement('div');
    glass.className = 'dialog-beside';
    glass.setAttribute('aria-hidden', 'true');
    glass.setAttribute('data-keep-live', '');
    glass.addEventListener('click', (e) => glass.does(e.clientX, e.clientY));
  }
  glass.does = does;
  glass.style.zIndex = getComputedStyle(top.el).zIndex;
  if (glass.nextElementSibling !== top.el) top.el.before(glass);
}

function notify() {
  for (const fn of subscribers) fn(stack.length);
}

function focusInitial(entry) {
  const { el, opts } = entry;
  let target = null;
  if (typeof opts.initialFocus === 'function') target = opts.initialFocus(el);
  else if (typeof opts.initialFocus === 'string') target = el.querySelector(opts.initialFocus);
  else if (opts.initialFocus) target = opts.initialFocus;
  if (!target) target = el.querySelector('[data-autofocus]');
  if (!target || !shown(target)) target = focusables(el)[0] || el;
  target.focus({ preventScroll: true });
}

/** Opens `el` as a modal dialog (idempotent). */
export function openDialog(el, opts = {}) {
  if (!el || !el.isConnected || stack.some((d) => d.el === el)) return;
  const active = document.activeElement;
  const entry = { el, opts, opener: active && active !== document.body ? /** @type {HTMLElement} */ (active) : null };
  stack.push(entry);
  if (opts.byItself) cameUp(el);
  describe(entry);
  sync();
  focusInitial(entry);
  notify();
}

/** Closes `el` and, when it was the topmost, gives focus back to what opened it. */
export function closeDialog(el) {
  const at = stack.findIndex((d) => d.el === el);
  if (at < 0) return;
  const [entry] = stack.splice(at, 1);
  const wasTop = at === stack.length;
  sync();
  const insideOrNowhere = !document.activeElement || document.activeElement === document.body || el.contains(document.activeElement);
  if (wasTop && insideOrNowhere) {
    const under = stack[stack.length - 1];
    const back = !under || (under.el.contains(entry.opener) && !entry.byMouse) ? entry.opener : null; // a card opened from a panel gives the focus back to the button in it
    if (under && !(back && shown(back))) focusInitialIfLost(under);
    else if (back && back.isConnected && shown(back) && !back.closest('[inert]')) {
      back.focus({ preventScroll: true });
      if (entry.byMouse) back.blur(); // (Tab goes on from there all the same)
    }
  }
  notify();
}

/**
 * `el` was pressed, and a dialog that this opened has the focus by now. By the mouse: Space is the pause key, and with the focus back on "?" or "Retreat" it opened that card again.
 * By a finger: Safari gives a pressed button no focus, so the dialog has not found out who opened it, and a screen reader on an iPhone was left at the top of the page.
 */
export function openedBy(el, mouse) {
  const top = stack[stack.length - 1];
  if (mouse) { for (const d of stack) if (d.opener === el) d.byMouse = true; } else if (top && !top.opener && !top.el.contains(el)) top.opener = el;
}

function focusInitialIfLost(entry) {
  if (!entry.el.contains(document.activeElement)) focusInitial(entry);
}

/**
 * A panel that its scene shows and hides with `el.hidden`: it is a dialog exactly while it is visible.
 * @returns {() => void} stops watching
 */
export function watchDialog(el, opts = {}) {
  const apply = () => { if (el.hidden) closeDialog(el); else openDialog(el, opts); };
  const mo = new MutationObserver(apply);
  mo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  if (!el.hidden) queueMicrotask(apply);
  return () => { mo.disconnect(); closeDialog(el); };
}

/** Hears how many dialogs are open (0 = none), whenever it changes. Returns an unsubscribe function. */
export function onDialogChange(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export const dialogCount = () => stack.length;
export const isDialogOpen = () => stack.length > 0;

// One listener for the whole page: the topmost dialog owns Escape and Tab.
if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation(); // nothing under the dialog (selection clearing, a panel's own Escape) sees it
    if (top.opts.onEscape === null || e.repeat || isStaleKey(top.el)) return; // (held, it closes one thing, not all that lie under it)
    (top.opts.onEscape || (() => closeDialog(top.el)))();
    return;
  }
  if (!isTab(e)) return;
  const list = focusables(top.el);
  if (!list.length) { e.preventDefault(); top.el.focus(); return; }
  const first = list[0];
  const last = list[list.length - 1];
  const active = document.activeElement;
  if (!top.el.contains(active)) { e.preventDefault(); first.focus(); return; }
  if (e.shiftKey && (active === first || active === top.el)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}, true);

// If focus ever lands outside the topmost dialog (a script, a click on something that slipped through), bring it back.
if (typeof document !== 'undefined') document.addEventListener('focusin', (e) => {
  const top = stack[stack.length - 1];
  if (!top || top.el.contains(e.target) || e.target.closest?.('[data-keep-live]')) return;
  focusInitial(top);
});
