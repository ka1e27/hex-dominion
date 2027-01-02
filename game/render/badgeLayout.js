// How large the troop numbers of a map are, and where they stand. Pure: no canvas (render/sites.js, units.js and intelMarks.js draw them).
//
// A badge used to be drawn in the size of its settlement alone: on a phone held upright four battles in five had their numbers under 11 px, half of
// them at 8 px or less, on one held sideways at 6 (DESIGN §7.5a: map chips 11 px). A number has a least size of its own now. It grows downward,
// so the roofs stay in sight; two that would touch move apart by a few pixels; and where there is no room at all they are smaller again, all of
// them alike, never smaller than their settlement would have them.
import { BADGES as B } from '../config/badges.js';

/** The height of a badge that belongs to something drawn at `s` px per hex. */
export const badgeHeight = (s, minFont = 0) => Math.max(B.minHeightPx, s * B.heightPerHex, minFont / B.fontShare);

/** How wide a number is, in ems. */
export const labelEms = (label) => [...String(label)].reduce((n, c) => n + (c === '.' ? B.digitEm / 2 : B.digitEm), 0);

/** The width of a badge of height `h` round a number of `ems`. */
export const badgeWidth = (h, ems) => Math.max(h * 1.2, (ems * B.fontShare + B.padShare) * h);

/** Moves the badges that touch apart, each at most its `p.max` px from its place. True when none touches another any more. */
function part(at, widths, h) {
  for (let round = 0; round < 24; round++) {
    let touching = false;
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const [a, b] = [at[i], at[j]];
        const dx = b.x + b.dx - a.x - a.dx;
        const dy = b.y + b.dy - a.y - a.dy;
        const overX = (widths[i] + widths[j]) / 2 + B.gapPx - Math.abs(dx);
        const overY = h + B.gapPx - Math.abs(dy);
        if (overX <= 0.01 || overY <= 0.01) continue;
        touching = true;
        const sideways = overX <= overY;
        const move = sideways ? (overX / 2) * (dx < 0 ? -1 : 1) : (overY / 2) * (dy < 0 ? -1 : 1);
        if (sideways) { a.dx -= move; b.dx += move; } else { a.dy -= move; b.dy += move; }
      }
    }
    if (!touching) return true;
    for (const p of at) { p.dx = Math.max(-p.max, Math.min(p.max, p.dx)); p.dy = Math.max(-p.max, Math.min(p.max, p.dy)); }
  }
  return false;
}

/**
 * @param {{x:number, y:number, ems:number}[]} sites where each badge would stand, in px (only their distances count), and how wide its number is
 * @param {number} s px per hex the settlements are drawn at
 * @param {number} minFont the least height of a number, in px
 * @returns {{h:number, at:{dx:number, dy:number, w:number}[]}} the height of every badge, and how far each stands from its place
 */
export function layoutBadges(sites, s, minFont) {
  const natural = badgeHeight(s);
  const max = sites.map((p) => s * (sites.some((q) => q !== p && Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1) ? B.shiftShared : B.shiftPerHex));
  for (let font = minFont; ; font -= 1) {
    const h = Math.max(natural, font / B.fontShare);
    const down = (h - natural) / 2;
    const widths = sites.map((p) => badgeWidth(h, p.ems));
    const at = sites.map((p, i) => ({ x: p.x, y: p.y, dx: 0, dy: 0, max: max[i] }));
    if (part(at, widths, h) || h <= natural) return { h, at: at.map((p, i) => ({ dx: p.dx, dy: p.dy + down, w: widths[i] })) };
  }
}

/**
 * Something `w` px wide at `x` is moved inward from the screen's edge until it is on it whole. What belongs to a settlement that is dragged off the screen goes with it,
 * without a jump: twice as fast, until it stands at its place again.
 */
export function onScreen(x, w, width) {
  const half = w / 2 + B.edgePx;
  if (x < half) return Math.max(x, half + 2 * Math.min(0, x));
  if (x > width - half) return Math.min(x, width - half + 2 * Math.max(0, x - width));
  return x;
}

const covered = (x, y, w, h, o) => Math.max(0, Math.min(x + w / 2, o.x + o.w / 2) - Math.max(x - w / 2, o.x - o.w / 2)) * Math.max(0, Math.min(y + h / 2, o.y + o.h / 2) - Math.max(y - h / 2, o.y - o.h / 2));

/**
 * Where words of `w` x `h` px that belong to a badge stand: under it, or, where they would lie on another badge or other words, over it or beside it. With no free
 * place, where they cover least. Those of a settlement on the screen are on it whole.
 * @param {{x:number, y:number, w:number, h:number}} box the badge: its middle and its size, in px
 * @param {{x:number, y:number, w:number, h:number}[]} taken what is there already
 * @param {number} width of the screen
 * @returns {{x:number, y:number}} their middle
 */
export function spotBeside(box, w, h, taken, width) {
  const down = (box.h + h) / 2 + B.wordGapPx;
  const aside = (box.w + w) / 2 + B.wordGapPx;
  let best = null;
  for (const [x, y] of [[box.x, box.y + down], [box.x, box.y - down], [box.x + aside, box.y], [box.x - aside, box.y]]) {
    const at = { x: onScreen(x, w, width), y, hides: 0 };
    for (const o of taken) at.hides += covered(at.x, y, w, h, o);
    if (!best || at.hides < best.hides - 0.5) best = at;
    if (best.hides < 0.5) break;
  }
  return { x: best.x, y: best.y };
}
