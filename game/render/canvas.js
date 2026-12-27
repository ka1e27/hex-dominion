// Off-screen canvases (browser only): every render cache makes and gives back its bitmaps here.
//
// A canvas that is merely dropped keeps its memory until the browser's garbage collector comes by, and Safari's takes its time: two looks around
// the map and a battle held 390 MB for 170 in use. An iPhone or iPad up to iOS 16 refuses every new canvas once those of the page hold 224 to 384 MB
// (`getContext` answers null), and from then on the map was not drawn any more (PLAN-PHASE17 17AB). So
//  * a cache gives back what it lets go of, and keeps less on a phone or a tablet;
//  * there all of them together stay within one allowance: before a new one is made the land seen longest ago gives way (terrainCache.js);
//  * a refused picture is left out for a frame, never the frame with it. Before the next one everything that is not in view goes (renderer.js
//    makeRoom), and the page keeps clear of what it was refused at.
//
// And a browser can lose what was painted on them: its graphics process was restarted (a driver, a laptop that woke up), or the phone let go of it while
// the page was in the background. The canvases stay and are blank, for good: the map was an empty sea until the page was loaded again (17AC). The browser
// says so with an event, Safari does not; `losses()` counts both, and whoever keeps something painted paints it again when the count has changed.

const HANDHELD_PX = 48e6; // 183 MB, beside the screen's own canvas (5 MB on a phone, 12 to 22 on a tablet)
const LOOK_PX = 300; // the side of the canvas for a look: more than any continent has parts, and a small one would not live on the graphics card, from where each would be fetched

let handheld = false;
let allowed = Infinity;
let total = 0; // pixels of the canvases made here and not given back
let refused = 0;
let lost = 0;
const sizes = new WeakMap();
const givers = new Set();

/** A phone or a tablet? (main.js tells it at boot.) */
export function setHandheld(on) { handheld = !!on; allowed = handheld ? HANDHELD_PX : Infinity; }
export const onHandheld = () => handheld;
/** Pixels that all canvases together may still take; below 0: too many are held. */
export const roomLeft = () => allowed - total;
/** `fn(px)` lets go of what is not in view until `roomLeft()` is `px`, or nothing is left to let go of. Returns the way to take it back. */
export function giveWay(fn) { givers.add(fn); return () => givers.delete(fn); }
/** How often a canvas was refused. */
export const refusals = () => refused;
/** How often the browser lost what was painted. */
export const losses = () => lost;
const onLost = (e) => { if (e.currentTarget.width > 0) lost += 1; }; // (one that was given back has nothing to lose)

/** @param {number} w @param {number} h  device pixels. Null without a DOM (unit tests). */
export function makeCanvas(w, h) {
  const cw = Math.max(1, Math.ceil(w));
  const ch = Math.max(1, Math.ceil(h));
  if (roomLeft() < cw * ch) for (const fn of givers) fn(cw * ch);
  let c = null;
  if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(cw, ch);
  else if (typeof document !== 'undefined') c = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
  if (!c) return null;
  sizes.set(c, cw * ch);
  total += cw * ch;
  return c;
}

/** The 2D context of any canvas, or null when the page may hold no more: leave that picture out, and ask again when it is drawn next. */
export function contextOf(canvas, options) {
  if (!canvas || !canvas.getContext) return null;
  const ctx = canvas.getContext('2d', options);
  if (ctx) { canvas.addEventListener?.('contextrestored', onLost); return ctx; }
  if (sizes.has(canvas)) freeCanvas(canvas);
  refused += 1;
  allowed = Math.min(allowed, total * 0.85);
  return null;
}

/** Looks at one pixel of each picture that `pictures()` gives, all of them opaque: a blank one was lost, and the browser did not say so. False: there was no room to look. */
export function lookForLosses(pictures) {
  const c = makeCanvas(LOOK_PX, LOOK_PX);
  const ctx = contextOf(c);
  if (!ctx) return false;
  const seen = pictures(); // (those that did not give way to the canvas above)
  seen.forEach((p, i) => ctx.drawImage(p, p.width >> 1, p.height >> 1, 1, 1, i, 0, 1, 1));
  ctx.fillRect(seen.length, 0, 1, 1); // and one that is there: a browser may keep a page from reading its canvases
  const { data } = ctx.getImageData(0, 0, LOOK_PX, 1);
  freeCanvas(c);
  const blank = (i) => data[i * 4 + 3] < 128;
  if (seen.some((_, i) => blank(i)) && !blank(seen.length)) lost += 1;
  return true;
}

/** Gives a canvas's memory back at once. It cannot be drawn from any more. */
export function freeCanvas(canvas) {
  if (!canvas) return;
  total -= sizes.get(canvas) || 0;
  sizes.delete(canvas);
  canvas.width = 0;
  canvas.height = 0;
}

/** Empties a cache (a Map) whose entries hold their bitmap in `canvas`. */
export function freeAll(cache) {
  for (const e of cache.values()) freeCanvas(e.canvas);
  cache.clear();
}
