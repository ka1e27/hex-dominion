// Presses: the two rules every panel relies on. Browser only.
//
//   THE CLICK RULE       nothing moves or goes from under a press: a change that a TIMER or a refresh makes to a panel (a note that leaves, a question that
//                        takes itself back, the chip of a battle that has ended) waits for the press that is on (`pressSafeTimeout`, `pressing`). Under a
//                        finger it would slide or hide the very button being pressed, and the click is lost (tools/hintMonitor.js measures it).
//   A PRESS ACTS ONLY ON WHAT WAS THERE WHEN IT BEGAN   "Continue" uncovers the Boon draft, "Scout" gives way to "Sabotage", and a tap on the map opens a
//                        region's card under the very finger (a phone sends the tap's click only after that). So the second click of a double click, a
//                        held Enter or that one tap used to choose something its player had never seen: a Boon for the whole dynasty, an attack.
//                        A button that stays but now means something else (Reroll's next offer, the next Festival at a higher price) says so: `renewed`.
//                        And what comes up by itself (the card after a battle, the draft after a Relic's moment) takes no press that was on its way: `cameUp`.
//                        A panel that somebody opens answers at once: every press that is meant counts.
//                        All of it goes by when the finger pressed and when the picture changed, not by when a busy page got round to them: on a slow phone
//                        a tap gets no answer while a battle is built, and the player taps again (`when`, `onceShown`).
//
// The toast column has a click rule of its own, for presses on a toast (ui/toasts.js).
const SETTLE_MS = 250;  // a touch's click comes after the finger lifts
const LOOK_MS = 60;
const BURST_MS = 400;   // presses this close together, at one place, are one gesture: a double click, a double tap
const BURST_PX = 24;
const DRAG_PX = 10;     // a press on the map that went farther was a drag, not a tap (input/pointer.js tapThreshold)
const SLID_PX = 8;      // a neighbour that moved farther meanwhile has come under the finger like anything new
const NEW_MS = 700;     // what came under the finger meanwhile counts once it has been there this long: somebody who taps on and on is answered
const REACT_MS = 300;   // nobody answers what they see sooner than this (to see it, and to stop a finger on its way): an earlier press was meant for what was there before
const CONTROL = 'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="switch"], [role="radio"]';

const held = new Map(); // what is down -> what it is on: a pointer's id, or 'key' while Space or Enter is (a held key confirms like a finger: ui/holdConfirm.js)
let upAt = -Infinity;
let upFrom = null;

// --- what was there ------------------------------------------------------------------------------------------------------------------------------------
/**
 * One gesture: a press and the ones that follow it closely, by the finger's own times.
 * @typedef {{ x: number, y: number, run: number, down: number, at: number, asked: number, heard: number, shown: number, n: number,
 *   there: Map<Element, DOMRect|null>, first: Element|null, since: Map<Element, number>, owed: number, turn: object|null }} Burst
 *   run: its first press (of quick key presses, each a gesture of its own, the first one's); down: the press in hand; at: the last one heard of (a held key goes
 *   on); asked: the first one that did something and whose answer was, or is, still to come; heard: when the page heard of the press in hand; shown: when the
 *   player can see what the last one did; there: what lay at the place as it began, and where it stood (`around`); since: what came meanwhile, and when; owed:
 *   clicks still to come
 */
/** @type {Burst|null} */
let burst = null; // the pointer's: the last press and the ones it follows on from
/** @type {Burst|null} */
let keys = null;  // the same for Space, Enter and Escape
let keyAt = -Infinity; // when one of them last went down or up: the click it makes comes with it
/** @type {{ el: Element, at: number }|null} */
let came = null;  // what last came up by itself: a card, a moment

/** Calls `fn` when what the page has just done is on the screen: when the frame after the next one begins. */
function onceShown(fn) {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(fn));
  else fn();
}

/** A press of `b` did something, maybe: until the player has had time to see that, another one at the same place is still about the old picture. */
function acted(b) {
  if (!b) return;
  if (b.shown < Infinity) b.asked = b.at; // (else an earlier press still waits for its answer)
  const turn = b.turn = {};
  b.shown = Infinity;
  onceShown(() => { if (b.turn === turn) b.shown = Date.now(); });
}

const newBurst = (x, y, at, there, first, run = at) => ({ x, y, run, down: at, at, asked: at, heard: 0, shown: 0, n: 0, there, first, since: new Map(), owed: 0, turn: null });

/** When the finger (or the key) did it, by Date.now(): a page that was busy hears of it late. */
function when(e) {
  const late = performance.now() - e.timeStamp;
  return Date.now() - (late > 0 && late < 5000 ? late : 0); // (else it is on some other clock)
}

/** What a press on `t` is on: its control (a label's: the field it stands for), or itself where it is in none. */
function thing(t) {
  const c = t && t.closest ? t.closest(CONTROL) || t : null;
  return (c && c.control) || c;
}

/** Everything that can be pressed at a place and a fingertip around it, now, and where it stands: null for what is pressed, which is meant wherever it goes. */
function around(x, y, target) {
  const map = new Map();
  for (const r of [BURST_PX / 2, BURST_PX]) for (let a = 0; a < 8; a++) {
    const t = thing(document.elementFromPoint(x + r * Math.cos(a * Math.PI / 4), y + r * Math.sin(a * Math.PI / 4)));
    if (t && !map.has(t)) map.set(t, t.getBoundingClientRect());
  }
  return map.set(thing(target), null);
}

/** It lay at the place of `b` when that began, and still stands where it stood ("Heal" goes when the General is well, and "Respec" slides into its place). */
function stayed(t, b) {
  const was = b.there.get(t);
  if (!was) return was === null;
  const is = t.getBoundingClientRect();
  return Math.hypot(is.left - was.left, is.top - was.top) < SLID_PX;
}

/** True while `t` is too new for the press in hand: it came under the finger after the press (or the burst it belongs to) had begun. */
function isNew(t, b) {
  if (!t || !b) return false;
  let since = b.since.get(t);
  if (came && came.el.contains(t)) {
    if (b.run <= came.at) since = Math.max(came.at, since || 0);
    else if (b.down - came.at < REACT_MS) return true;
  }
  if (since === undefined) {
    if (stayed(t, b) || (b.first && t.contains(b.first)) || (came && came.el === t)) return false; // (what holds the pressed element was there with it)
    b.since.set(t, since = Date.now());
  }
  return b.down - since < NEW_MS; // (so a key that is held never means what came after it)
}

/** True for a press at `at` that is one gesture with the last one of `b`: right after it, or before the player could answer what that one did. */
const goesOn = (b, at) => !!b && (at - b.at < BURST_MS || at < b.shown + REACT_MS);

/**
 * The same for a key. Nobody presses one twice by habit, and the focus goes ahead to what comes next: Enter opens a region's card and Enter attacks, however
 * quick. It goes on only while it is held (`repeat`), or where it was pressed for want of an answer: before that was on the screen, or just as it came at last.
 */
const keyGoesOn = (b, e, at) => !!b && (e.repeat || at < b.shown + (b.shown - b.asked > BURST_MS ? REACT_MS : 0));

function onPointerDown(e) {
  if (e.button) return; // the main button: a right click opens a menu, and its release may never come
  held.set(e.pointerId, e.target);
  const at = when(e);
  if (!goesOn(burst, at) || Math.hypot(e.clientX - burst.x, e.clientY - burst.y) > BURST_PX) burst = newBurst(e.clientX, e.clientY, at, around(e.clientX, e.clientY, e.target), e.target);
  burst.n += 1;
  burst.down = burst.at = at;
  burst.heard = Date.now();
  burst.owed += 1;
  isNew(thing(e.target), burst); // its time starts with the first press that finds it
}

function onPointerUp(e) {
  if (held.has(e.pointerId) && burst) {
    const dragged = Math.hypot(e.clientX - burst.x, e.clientY - burst.y) > DRAG_PX && !(burst.first && burst.first.closest(CONTROL));
    if (dragged) burst = null; // the map was moved, or troops sent: a tap after it is no second one
    else acted(burst); // (the map answers the release, a button the click after it)
  }
  lift(e.pointerId);
}

function onKeyDown(e) {
  const presses = e.key === ' ' || e.key === 'Enter'; // (Escape presses nothing, it closes what is on top)
  if (!presses && e.key !== 'Escape') { if (e.key !== 'Shift') keys = null; return; } // Tab and the arrows move on: the next Enter is meant for where they lead
  const on = document.activeElement;
  const at = when(e);
  if (!keyGoesOn(keys, e, at)) keys = newBurst(0, 0, at, new Map([[thing(on), null]]), null, goesOn(keys, at) ? keys.run : at);
  keys.at = at;
  if (!e.repeat) keys.down = at;
  if (presses) { held.set('key', on); keyAt = Date.now(); }
  if (!isNew(thing(on), keys)) acted(keys); // (its time starts with the first press that finds it; a press that goes nowhere changes nothing)
}

/** The click (or, before it, the mouse press a tap stands for: it opens a list) of a press on something that was not there yet goes nowhere. */
function onClick(e) {
  if (!e.isTrusted || e.button) return; // a script's own click passes (a hold button lets its click through: ui/holdConfirm.js)
  let b = burst;
  if (e.type === 'click') {
    if (!e.detail) b = Date.now() - keyAt < LOOK_MS ? keys : null; // Enter clicks as it goes down, Space as it comes up (else it is an assistive click, or a field's by its label)
    else if (b) { if (b.owed > 0) b.owed -= 1; else b = null; } // one click to a press (both presses of a double tap may be in before the first one's click is): any more are no press
  }
  if (b && isNew(thing(e.target), b)) { e.preventDefault(); e.stopImmediatePropagation(); }
  else acted(b);
}

// --- what is down --------------------------------------------------------------------------------------------------------------------------------------
function lift(what) {
  if (!held.has(what)) return;
  upFrom = held.get(what);
  held.delete(what);
  upAt = Date.now();
}

if (typeof window !== 'undefined') {
  const on = (type, fn) => window.addEventListener(type, fn, true);
  on('pointerdown', onPointerDown);
  on('pointerup', onPointerUp);
  on('pointercancel', (e) => { lift(e.pointerId); burst = null; }); // it became a scroll: no click will come
  on('pointermove', (e) => { if (!e.buttons) lift(e.pointerId); }); // a release that never came (a list that opened over the page took it)
  on('keydown', onKeyDown);
  on('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') keyAt = Date.now(); lift('key'); });
  on('mousedown', onClick);
  on('click', onClick);
  window.addEventListener('blur', () => [...held.keys()].forEach(lift)); // the window's own blur (no capture): the release went to another window
}

/** A press is on, or has only just ended (its click may still come); with `within`, one that is on something inside it. */
export function pressing(within = null) {
  const inside = (t) => !within || (!!t && within.contains(t));
  for (const t of held.values()) if (inside(t)) return true;
  return Date.now() - upAt < SETTLE_MS && inside(upFrom);
}

/** The same, but over as soon as its click has come: for what a press itself changes, which must show at once (a battle that a press on its row opens). */
export const clickDue = (within = null) => pressing(within) && (held.size > 0 || (!!burst && burst.owed > 0));

/** The pointer's press in hand is the second (or a later one) of a double click. */
export const isDoublePress = () => !!burst && burst.n > 1 && Date.now() - burst.heard < NEW_MS;

/** `el` comes up by itself, over what the player is doing (a dialog says so with `byItself`: ui/dialogs.js): a press that was on its way already does not mean anything in it. */
export function cameUp(el) {
  const c = came = { el, at: Infinity };
  onceShown(() => { c.at = Date.now(); });
}

/** For what comes up by itself (`cameUp`) and listens for a key itself, as a moment does and a dialog for Escape: true for one that went down before the player could have seen it. */
export const isStaleKey = (el) => !!came && came.el === el && isNew(el, keys);

/** `el` stays where it is but stands for something else from now on (the next price, another offer, the next page): a press that began before does not mean it. */
export function renewed(el) {
  for (const b of [burst, keys]) if (b) b.since.set(el, Date.now());
}

/**
 * setTimeout for a change that moves or hides a control: due during a press, it waits until the press is over.
 * @param {() => void} fn
 * @param {number} ms
 * @returns {() => void} calls it off
 */
export function pressSafeTimeout(fn, ms) {
  let timer = setTimeout(function due() {
    if (pressing()) timer = setTimeout(due, LOOK_MS);
    else fn();
  }, ms);
  return () => clearTimeout(timer);
}
