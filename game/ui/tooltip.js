// Pointer-following tooltip (DESIGN §4.3 drag-to-send preview). Browser
// only; no game-logic imports. Snaps directly to the pointer position (no
// smoothing lag) since it's meant to feel precise during a drag.
// createTapNote: what a tapped label means, beside the finger, over an open dialog.
import { h } from './dom.js';
import { announce } from './live.js';
import { uiEdges } from './screen.js';

const OFFSET_X = 16;
const OFFSET_Y = 20;

export function createTooltip() {
  const textEl = h('span.tooltip-text', {}, '');
  const el = h('div.tooltip', { hidden: true }, textEl);

  /** @param {{ visible: boolean, x?: number, y?: number, text?: string }} data */
  function update(data) {
    if (!data) return;
    if (data.text != null) textEl.textContent = data.text;
    el.hidden = !data.visible; // shown first: a hidden one has no size to keep on the screen
    if (data.visible && typeof data.x === 'number' && typeof data.y === 'number') {
      const { left, right } = uiEdges();
      const x = Math.max(left + 4, Math.min(data.x + OFFSET_X, right - el.offsetWidth - OFFSET_X));
      el.style.left = `${x}px`;
      el.style.top = `${Math.max(4, Math.min(data.y + OFFSET_Y, window.innerHeight - el.offsetHeight - 4))}px`; // a finger near the top held the words above the screen
    }
  }

  function destroy() {}

  return { el, update, destroy };
}

/**
 * Touch has no hover: a tapped label says what its `title` holds. On the map a toast does it; while a dialog is open the toasts wait (none may cover it), and
 * the words came out only after it closed (PLAN-PHASE17 17L). There this note says it at once, above the finger. It never takes a press; it goes at the next
 * one, after `ms`, or when the shell hides it (a dialog opened or closed).
 */
export function createTapNote() {
  const el = h('div.tooltip.is-note', { hidden: true, 'data-keep-live': '', 'aria-hidden': 'true' }); // the live region reads it out
  let timer = 0;
  const hide = () => { clearTimeout(timer); el.hidden = true; };
  /** @param {string} text @param {number} x @param {number} y the tap, in viewport px */
  function show(text, x, y, ms = 4500) {
    clearTimeout(timer);
    el.textContent = text;
    el.hidden = false;
    const w = el.offsetWidth, hgt = el.offsetHeight, m = 8;
    const { left, right } = uiEdges();
    el.style.left = `${Math.max(left + m, Math.min(x - w / 2, right - w - m))}px`;
    el.style.top = `${y - hgt - 18 >= m ? y - hgt - 18 : Math.min(y + 26, window.innerHeight - hgt - m)}px`;
    announce(text);
    timer = setTimeout(hide, ms);
  }
  window.addEventListener('pointerdown', hide, true);
  return { el, show, hide };
}
