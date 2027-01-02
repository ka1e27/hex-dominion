// Stacked auto-dismiss toasts (ARCHITECTURE §8). Browser only. Every call to
// `update()` pushes ONE new toast — there is no persistent "current state"
// to diff against, so this component intentionally does not follow the
// diff-on-update pattern the way the others do. One exception: a toast that
// carries an `id` a toast on screen already has (or, without one, the very same
// words) UPDATES that toast in place and restarts its timer, so a run of the same
// kind of event (a spree in the War Council) is one toast, not a pile.
import { h } from './dom.js';
import { icon } from './icons.js';
import { dotted } from './format.js';

const DEFAULT_ICON = { info: 'bell', success: 'star', warning: 'flame' };
const DEFAULT_DURATION_MS = 4200;
const typeOf = (toast) => toast.type || 'info';
const iconOf = (toast) => toast.icon || DEFAULT_ICON[typeOf(toast)] || 'bell';

/**
 * @typedef {Object} ToastData
 * @property {string} [id]
 * @property {'info'|'success'|'warning'} [type]
 * @property {string} message
 * @property {string} [icon]
 * @property {number} [duration]  ms before auto-dismiss
 * @property {{ label: string, ariaLabel?: string, onClick: () => void }} [action]  one button in the toast ("Go"); pressing it also dismisses the toast
 * @property {{ label: string, ariaLabel?: string, onClick: () => void }} [secondary]  a second, quieter button before it (a world event's "Decline")
 * @property {string} [seal]  an icon name: a wax seal that stamps down on the toast (a completed contract, PLAN-PHASE4 §4A); still under Reduce Motion
 * @property {string} [accent]  a colour for the toast's accent (`--toast-accent`, `--vendetta-color`): a Vendetta banner's pennant in the leader's colour
 * @property {string} [className]  extra classes on the toast ('is-event': a world event's wide toast, buttons under the words)
 * @property {string[]} [aliases]  ids this toast also answers to in has() / dismissId() (a merged toast: the shell's post-battle digest)
 * @property {boolean} [now]  the answer to a press (a power refused): it waits for no leader's banner and behind no other news, and never comes back later (an
 *   offer that its envelope brought back does, like any offer)
 * @property {boolean} [stays]  news of the player or the device, not of this realm: another realm does not take it away (`clear`)
 * @property {{ icon?: string, type?: string, message: string }[]} [lines]  several pieces of news in one toast, a row each with its own icon instead of the toast's (`message` is all of
 *   them in one, which the toast is known by)
 * @property {() => void} [onClose]  its x was pressed (not a button, and not its time): news that is posted again every second (a raid's countdown) then stays away
 */

export function createToasts() {
  // `data-keep-live`: a dialog never makes the toasts inert, so they are still announced. Each toast's MESSAGE is its own polite status (not the whole
  // toast, so its Dismiss button is not read out); the text is set a moment after the node exists, which is what makes it announce. A toast that is updated in
  // place (a spree of purchases) changes that text once: one announcement of the latest words.
  const el = h('div.toasts', { 'data-keep-live': '' });
  let seq = 0;
  // THE CLICK RULE for the column (Phase 15B): while a finger or the mouse is down on a toast, and for PRESS_SETTLE_MS after it lifts (a touch's click comes
  // after touchend), nothing in the column moves: a new toast waits in the queue, a dismissed one keeps its (invisible) room, and an updated message keeps
  // its words until the press is over (a longer line can wrap and move the buttons). main.js holds a new leader banner too (`pressHeld`), which would push
  // the whole column down: on a slow device that slid a Duel's Decline 124 px away under the press and the decline was lost.
  const PRESS_SETTLE_MS = 250;
  let pressing = false;
  let pressUpAt = -1e9;
  const pressHeld = () => pressing || Date.now() - pressUpAt < PRESS_SETTLE_MS;
  /** Runs `fn` now, or once the press on the column is over. */
  const afterPress = (fn) => { if (!pressHeld()) { fn(); return; } setTimeout(() => afterPress(fn), pressing ? 60 : Math.max(20, PRESS_SETTLE_MS - (Date.now() - pressUpAt) + 10)); };
  const fill = (el, toast, message) => {
    if (!toast.lines) { el.textContent = dotted(message); return; }
    el.replaceChildren(...toast.lines.map((l) => h(`span.toast-line.is-${typeOf(l)}`, {}, icon(iconOf(l), 16), h('span', {}, dotted(l.message)))));
  };
  const say = (node, message) => { clearTimeout(node._sayTimer); node._sayTimer = setTimeout(() => afterPress(() => { const m = node.querySelector('.toast-message'); if (m && node.dataset.message === message) fill(m, node._data, message); }), 40); };
  el.addEventListener('pointerdown', (e) => { if (e.target instanceof Element && e.target.closest('.toast')) pressing = true; }, true);
  const pressEnd = () => { if (!pressing) return; pressing = false; pressUpAt = Date.now(); setTimeout(pump, PRESS_SETTLE_MS + 20); };
  if (typeof window !== 'undefined') { window.addEventListener('pointerup', pressEnd, true); window.addEventListener('pointercancel', pressEnd, true); }

  // A toast waits while it is being read: hovering it or focusing inside it pauses its timer; leaving restarts it with at least a couple of seconds (WCAG 2.2.1)
  const arm = (node, ms) => {
    clearTimeout(node._toastTimer);
    node._dueMs = ms;
    node._armedAt = Date.now();
    node._toastTimer = setTimeout(() => dismiss(node), ms);
  };
  const hold = (node) => {
    if (node._held) return;
    node._held = true;
    clearTimeout(node._toastTimer);
    node._dueMs = Math.max(2500, (node._dueMs ?? DEFAULT_DURATION_MS) - (Date.now() - (node._armedAt ?? Date.now())));
  };
  const release = (node) => {
    if (!node._held) return;
    node._held = false;
    arm(node, node._dueMs ?? 2500);
  };

  // While a modal dialog is open no toast may cover it: new toasts wait in a short queue (same id or same words merge, at most
  // QUEUE_CAP, oldest dropped) and the ones already on screen step back into it; they come out one by one when the last dialog closes.
  // Feedback for an action taken INSIDE a dialog is shown inside that dialog instead (the council's status line, Settings' Copied/Import lines).
  const QUEUE_CAP = 4;
  let held = false;
  let queue = [];
  let flushTimer = 0;
  function enqueue(toast) {
    queue = queue.filter((q) => !((toast.id != null && q.id === toast.id) || q.message === toast.message));
    queue.push(toast);
    if (queue.length > QUEUE_CAP) queue = queue.slice(-QUEUE_CAP);
  }
  /** Off the screen before its time: it comes back with what is left of it. (The answer to a press does not: it would be old news.) */
  function stepBack(node) {
    const left = (node._dueMs ?? DEFAULT_DURATION_MS) - (node._held ? 0 : Date.now() - (node._armedAt ?? Date.now()));
    if (left > 1200 && node._data && !node.classList.contains('is-answer')) enqueue({ ...node._data, message: node.dataset.message, duration: Math.max(2500, left) });
    if (!held && (mouseOn() || carries(node))) { dismiss(node); return; } // its room closes later
    clearTimeout(node._toastTimer);
    node.remove();
  }
  function setHeld(on) {
    on = !!on;
    if (on === held) return;
    held = on;
    clearTimeout(flushTimer);
    if (held) {
      for (const node of [...el.children]) {
        if (node.isConnected && !node.classList.contains('is-out')) stepBack(node); // gone at once: it must not show over the dialog even for the length of a fade
      }
    } else {
      const next = () => {
        if (held || !queue.length) return;
        update(queue.shift());
        if (queue.length) flushTimer = setTimeout(next, 450);
      };
      flushTimer = setTimeout(next, 250); // let the dialog's close animation start first
    }
  }

  // A cap on how many toasts show at once (the shell sets it: a phone's top lane holds two notices, the leader banner counting as one). A new toast past
  // the cap waits in the same queue and comes out when one leaves; event offers jump that queue (they have a countdown), and the answer to a press waits for none.
  let maxVisible = Infinity;
  // a toast that asks for a decision against a clock (a world event's offer, a raid's or a Vendetta's Go) never waits behind news
  const urgent = (t) => !!(t && (t.action || String(t.className || '').includes('is-event')));
  const urgentNode = (n) => n.classList.contains('is-event') || !!n.querySelector('.toast-action');
  const showing = () => [...el.children].filter((n) => n.isConnected && !n.classList.contains('is-out'));
  // The same for the mouse on its way to a button: while it is on a notice that stays, nothing above that one closes up. (Its X slid away as the notice above
  // had run out, and the click went to the map.) A notice closed by the mouse itself makes room at once: the next one's X comes under it.
  let byMouse = false; // (what a finger has touched stays `:hover` after it has gone)
  el.addEventListener('pointerover', (e) => { byMouse = e.pointerType === 'mouse'; });
  const mouseOn = () => byMouse && showing().some((n) => n.matches(':hover'));
  // And for a finger on its way, which nobody can see coming: A NOTICE WITH A BUTTON DOES NOT MOVE BY ITSELF (PLAN-PHASE19 19D). An offer joins the column
  // under it, a notice that runs out above it leaves its room until the button has gone, and a rival's words go below (main.js). Only the player's own press closes up.
  const hasButton = (n) => !!n.querySelector('.toast-action');
  const asks = () => showing().filter(hasButton).length;
  const first = (n) => n.classList.contains('is-first');
  let tight = false;
  /** The column no longer fits on the screen (asked every frame): the room of what has left it is given up, and if that is not enough an offer does lead it (half of it was off a low screen). */
  const setTight = (on) => {
    if (on && tight && !pressHeld() && !mouseOn() && !el.querySelector('.is-out')) for (const n of showing()) if (n.classList.contains('is-event')) n.classList.add('is-first');
    tight = !!on;
  };
  /** Does a notice with a button stand under this one? */
  const carries = (node) => showing().some((n) => n !== node && hasButton(n) && (first(n) === first(node) ? !!(node.compareDocumentPosition(n) & 4) : first(node)));
  function pump() {
    clearTimeout(pumpTimer);
    if (held || !queue.length || showing().length >= maxVisible) return;
    if (pressHeld()) { pumpTimer = setTimeout(pump, 120); return; } // nothing joins the column under a press
    const i = [(t) => t.now, urgent].map((is) => queue.findIndex(is)).find((k) => k >= 0) ?? 0;
    const next = queue.splice(i, 1)[0];
    update(next);
    if (queue.length) pumpTimer = setTimeout(pump, 300);
  }
  let pumpTimer = 0;
  /** @param {number} n at most this many toasts on screen (Infinity = no cap); the newest beyond it step back into the queue. Asked every frame: a lower cap waits for a press on the column */
  function setMaxVisible(n) {
    const cap = n > 0 ? n : 0;
    if (cap === maxVisible || (cap < maxVisible && pressHeld())) return;
    maxVisible = cap;
    const live = showing();
    // the newest toasts that are not event offers step back first
    const extra = live.length - maxVisible;
    if (extra > 0) {
      const order = live.filter((x) => !urgentNode(x)).reverse().concat(live.filter(urgentNode).reverse());
      for (const node of order.slice(0, extra)) stepBack(node);
    } else pump();
  }

  /** @param {ToastData} toast */
  function update(toast) {
    if (!toast || !toast.message) return;
    if (held) { enqueue(toast); return; }
    // by its name, or, where it has none, by its words: the same ones do not stand twice (nor do they wait twice: `enqueue`)
    const live = showing().find((n) => (toast.id != null ? n.dataset.id === String(toast.id) : n.dataset.message === toast.message));
    if (live) {
      if (toast.action) live._action = toast.action.onClick;
      if (toast.secondary) live._secondary = toast.secondary.onClick;
      // its colour and icon follow the words, on screen and if it steps back into the queue ("Sound on" kept the crossed-out speaker; PLAN-PHASE17 17L)
      const was = live._data;
      live._data = { ...was, ...toast, action: toast.action || was.action, secondary: toast.secondary || was.secondary };
      if (typeOf(was) !== typeOf(toast) || iconOf(was) !== iconOf(toast)) {
        live.classList.replace(`toast-${typeOf(was)}`, `toast-${typeOf(toast)}`);
        live.firstElementChild.replaceWith(icon(iconOf(toast), 18));
      }
      say(live, toast.message);
      live.dataset.message = toast.message;
      if (live._held) { live._dueMs = toast.duration ?? DEFAULT_DURATION_MS; } else arm(live, toast.duration ?? DEFAULT_DURATION_MS);
      return;
    }
    if (pressHeld()) { enqueue(toast); clearTimeout(pumpTimer); pumpTimer = setTimeout(pump, 120); return; } // a new toast waits for the press to end
    if (showing().length >= maxVisible) {
      // an urgent toast (an offer, a Go) takes the slot of the newest ordinary toast (rather one that the mouse is not on), which steps back into the queue; so
      // does the answer to a press, which beside nothing but offers is one more for its short while
      const plain = urgent(toast) || toast.now ? showing().filter((n) => !urgentNode(n)) : [];
      const bump = plain.filter((n) => !n._held).pop() || plain.pop();
      if (bump) stepBack(bump);
      else if (!toast.now) { enqueue(toast); return; }
    }
    const actionBtn = toast.action ? h('button.btn.btn-primary.toast-action', {
      type: 'button',
      'aria-label': toast.action.ariaLabel || toast.action.label,
      onClick: () => { const fn = node._action; dismiss(node, true); if (fn) fn(); },
    }, toast.action.label) : null;
    const secondaryBtn = toast.secondary ? h('button.btn.btn-secondary.toast-action.toast-secondary', {
      type: 'button',
      'aria-label': toast.secondary.ariaLabel || toast.secondary.label,
      onClick: () => { const fn = node._secondary; dismiss(node, true); if (fn) fn(); },
    }, toast.secondary.label) : null;
    const node = h(`div.toast.toast-${typeOf(toast)}`, {},
      toast.lines ? null : icon(iconOf(toast), 18),
      h('span.toast-message', { role: 'status', 'aria-live': 'polite' }, ''),
      secondaryBtn,
      actionBtn,
      h('button.toast-close', { onClick: () => { dismiss(node, true); node._data.onClose?.(); }, 'aria-label': 'Dismiss' }, icon('close', 12)),
    );
    if (secondaryBtn) node.classList.add('has-two');
    if (toast.now && !urgent(toast)) node.classList.add('is-answer'); // (an offer that its envelope brought back is an offer like any other)
    if (toast.accent) { node.style.setProperty('--toast-accent', toast.accent); node.style.setProperty('--vendetta-color', toast.accent); }
    if (toast.seal) { node.classList.add('is-sealed'); node.appendChild(h('span.toast-seal', { 'aria-hidden': 'true' }, icon(toast.seal, 18))); }
    if (toast.className) node.classList.add(...String(toast.className).split(' ').filter(Boolean)); // e.g. 'is-event': a world event's wide toast
    if (node.classList.contains('is-event') && !asks() && !mouseOn()) node.classList.add('is-first'); // an offer leads the column
    node._action = toast.action ? toast.action.onClick : null;
    node._secondary = toast.secondary ? toast.secondary.onClick : null;
    node.addEventListener('pointerenter', () => hold(node));
    node.addEventListener('pointerleave', () => { if (!node.contains(document.activeElement)) release(node); });
    node.addEventListener('focusin', () => hold(node));
    node.addEventListener('focusout', () => { if (!node.matches(':hover')) release(node); });
    node._data = toast;
    node.dataset.id = toast.id ?? `t${++seq}`;
    if (Array.isArray(toast.aliases) && toast.aliases.length) node.dataset.aliases = toast.aliases.join(' ');
    node.dataset.message = toast.message;
    el.appendChild(node);
    say(node, toast.message);
    requestAnimationFrame(() => node.classList.add('is-in'));

    arm(node, toast.duration ?? DEFAULT_DURATION_MS);
  }

  /** @param {boolean} [pressed] by a press of the player on this very notice */
  function dismiss(node, pressed = false) {
    if (!node.isConnected) return;
    clearTimeout(node._toastTimer);
    node.classList.remove('is-in');
    node.classList.add('is-out');
    setTimeout(function close() { // its room closes only once no press, and no mouse, is on the column, and no button would come up with it
      if (pressHeld() || mouseOn() || (!pressed && !tight && carries(node))) { node.classList.add('is-gone'); setTimeout(close, 60); } else node.remove();
    }, 260);
    if (queue.length) pumpTimer = setTimeout(pump, 280); // the next one waiting for room
  }

  function destroy() {
    clearTimeout(flushTimer);
    clearTimeout(pumpTimer);
    queue = [];
    for (const node of [...el.children]) clearTimeout(node._toastTimer);
    el.replaceChildren();
  }

  /** Takes a toast away by its id (on screen or still queued): a raid's countdown once the band has arrived. */
  // a merged toast (the shell's digest) carries `aliases`: the ids of the toasts it stands for
  const isId = (id) => (q) => q.id === id || (Array.isArray(q.aliases) && q.aliases.includes(id));
  const nodeIs = (n, id) => n.dataset.id === String(id) || (n.dataset.aliases || '').split(' ').includes(String(id));
  function dismissId(id) {
    queue = queue.filter((q) => !isId(id)(q));
    for (const node of [...el.children]) if (nodeIs(node, id)) dismiss(node);
  }

  /**
   * Another realm begins (main.js clearNotices): what was said of the old one goes, on the screen or waiting. A merchant's offer stood in the new realm, and its buttons did nothing.
   * @param {(toast: ToastData) => boolean} keep
   */
  function clear(keep) {
    queue = queue.filter(keep);
    for (const node of showing()) if (!keep(node._data)) dismiss(node, true);
  }

  /** Is a toast with this id on screen or waiting in the queue? (A world event's countdown only updates a toast the player has not closed.) */
  function has(id) {
    return queue.some(isId(id)) || [...el.children].some((n) => nodeIs(n, id) && n.isConnected && !n.classList.contains('is-out'));
  }

  return { el, update, destroy, dismissId, clear, has, setHeld, setMaxVisible, setTight, isHeld: () => held, queued: () => queue.length, pressHeld, mouseOn, asks, count: () => showing().length };
}
