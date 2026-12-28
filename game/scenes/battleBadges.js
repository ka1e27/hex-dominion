// The troop numbers of a battle's settlements: one size for all of them, and a place for each where it touches no other (render/badgeLayout.js).
import { layoutBadges, labelEms, onScreen, spotBeside } from '../render/badgeLayout.js';
import { troopLabel } from '../render/sprites.js';
import { BADGES } from '../config/badges.js';
import { textScale } from '../ui/screen.js';

const SIZE = 0.95; // of a settlement's: its badge
const LIFT = 0.05; // the badge's middle above the settlement's place, in hexes

export function createBattleBadges({ camera, siteWorldPos, siteLabel, screenWidth }) {
  let widest = new Map(); // site id -> the widest number it has shown: a badge does not shift with every digit that goes
  let key = '';
  let fit = null;
  let index = new Map();
  let taken = []; // this frame's badges, and the words beside them so far

  function reset() { widest = new Map(); key = ''; fit = null; }

  const labelOf = (site) => siteLabel(site) ?? Math.floor(site.troops); // Night: '?'
  const minFont = () => BADGES.minFontPx * textScale();

  /** Once a frame, before anything asks: the arrangement for this zoom. */
  function update(sites) {
    arrange(sites);
    taken = sites.map(boxOf);
  }

  function arrange(sites) {
    const z = camera.zoom;
    let sum = 0;
    for (const site of sites) {
      const ems = Math.max(widest.get(site.id) || 0, labelEms(troopLabel(labelOf(site))));
      widest.set(site.id, ems);
      sum += ems;
    }
    const k = `${z.toFixed(3)}|${sites.length}|${sum.toFixed(1)}|${minFont()}`;
    if (k === key && fit) return;
    key = k;
    index = new Map(sites.map((site, i) => [site.id, i]));
    fit = layoutBadges(sites.map((site) => { const p = siteWorldPos(site); return { x: p.x * z, y: p.y * z, ems: widest.get(site.id) }; }), z * SIZE, minFont());
  }

  /** Where a settlement's number stands on the screen (its middle; whole, also at the edge), and how large it is. */
  function boxOf(site) {
    const p = siteWorldPos(site);
    const sp = camera.worldToScreen(p.x, p.y);
    const at = fit && index.has(site.id) ? fit.at[index.get(site.id)] : { dx: 0, dy: 0, w: 0 };
    return { x: onScreen(sp.x + at.dx, at.w, screenWidth()), y: sp.y - camera.zoom * LIFT + at.dy, w: at.w, h: fit ? fit.h : 0 };
  }

  /** Where words of `w` x `h` px about a settlement stand (their middle): the next ones keep off them as well. */
  function spotFor(site, w, h) {
    const at = spotBeside(boxOf(site), w, h, taken, screenWidth());
    taken.push({ ...at, w, h });
    return at;
  }

  return { reset, update, boxOf, spotFor, labelOf, minFont };
}
