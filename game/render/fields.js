// Farmland beside every hamlet, village and town (DESIGN §7.1; PLAN-PHASE26 26F): where the plots of a tile lie, and how they are drawn. A plot lies on open ground: beside the road and the river, never
// under them, and in woods, on a marsh or in the desert there is at most one, at the edge of the tile, with the trees beside it. (Plots used to lie across all of that, under trees, pools and roads.)
import { createRng } from '../core/rng.js';
import { courses } from './clearings.js';
import { hexPath } from './tiles.js';

// Crop colours: a small warm palette (wheat, ripe gold, green crop, young crop, fallow), kept close to grass so farmland is an accent on the biome, not a quilt over it.
const FIELD_TONES = ['#e8d17c', '#e0b95c', '#a2c766', '#94c060', '#c8a86c'];
const COVERED = new Set(['forest', 'pine', 'marsh', 'desert']); // no open ground: one plot, and none beside a road
const A = 0.66; // half extents of the layout box, in hex units; its corners stay inside the hex
const B = 0.56;
const GAP = 0.1;
const STRIP = 0.34; // how wide a field in a wood is at most
const VERGE = 0.06; // grass between a plot and the road

/**
 * The plots of a tile: two to four soft-edged rectangles with one direction per tile, each with its own crop, and plenty of grass between them.
 * @param {number} seed
 * @param {{ terrain: string, road: number, river: number }} tile
 * @returns {{ rot: number, u0: number, u1: number, v0: number, v1: number, tone: string, hedge: boolean, along: boolean, spacing: number }[]} each plot in its own turned frame, hex units round the
 *   tile's middle
 */
export function farmPlots(seed, tile) {
  const rng = createRng((seed >>> 0) || 1).next;
  const rot = Math.floor(rng() * 6) * (Math.PI / 6) + (rng() - 0.5) * 0.35;
  const roll = rng();
  const jit = () => rng() - 0.5;
  const cells = []; // [u0, u1, v0, v1]
  if (roll < 0.34) {
    const c = jit() * 0.3;
    cells.push([-A, A, -B, c - GAP / 2], [-A, A, c + GAP / 2, B]);
  } else if (roll < 0.76) {
    const c1 = -B / 3 + jit() * 0.2;
    const c2 = B / 3 + jit() * 0.2;
    cells.push([-A, A, -B, c1 - GAP / 2], [-A, A, c1 + GAP / 2, c2 - GAP / 2], [-A, A, c2 + GAP / 2, B]);
  } else {
    const cu = jit() * 0.3;
    const cv = jit() * 0.25;
    cells.push([-A, cu - GAP / 2, -B, cv - GAP / 2], [cu + GAP / 2, A, -B, cv - GAP / 2], [-A, cu - GAP / 2, cv + GAP / 2, B], [cu + GAP / 2, A, cv + GAP / 2, B]);
  }
  const rolled = cells.map(([u0, u1, v0, v1]) => {
    const tone = FIELD_TONES[Math.floor(rng() * FIELD_TONES.length)], skip = rng() < 0.2;
    const shrink = [rng() * 0.12, rng() * 0.12, rng() * 0.12, rng() * 0.12];
    const hedge = rng() < 0.6, along = rng() < 0.5, spacing = 0.12 + rng() * 0.05;
    return { rot: rot + jit() * 0.1, u0: u0 + shrink[0], u1: u1 - shrink[1], v0: v0 + shrink[2], v1: v1 - shrink[3], tone, skip, hedge, along, spacing };
  });
  const kept = rolled.filter((p) => !p.skip);
  const lanes = tile.road || tile.river ? courses(tile) : [];
  let plots = kept.length < 2 ? rolled : kept;
  if (COVERED.has(tile.terrain)) { // the one nearest the edge, and no wider than a strip: what grows there keeps most of the tile
    plots = lanes.length ? [] : [...plots].sort((a, b) => Math.abs(b.v0 + b.v1) - Math.abs(a.v0 + a.v1)).slice(0, 1)
      .map((p) => (p.v0 + p.v1 > 0 ? { ...p, v0: Math.max(p.v0, p.v1 - STRIP) } : { ...p, v1: Math.min(p.v1, p.v0 + STRIP) }));
  }
  return plots.map((p) => besideLanes(p, lanes)).filter((p) => p.u1 - p.u0 >= 0.2 && p.v1 - p.v0 >= 0.14 && (p.u1 - p.u0) * (p.v1 - p.v0) >= 0.1); // (a scrap of a field is a blot)
}

/** The plot cut back to one side of what runs through it: the side that leaves it the most land. */
function besideLanes(p, lanes) {
  const c = Math.cos(p.rot), n = Math.sin(p.rot);
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [x, y, half] of lanes) {
    const u = x * c + y * n, v = y * c - x * n, m = half + VERGE;
    if (u < p.u0 - m || u > p.u1 + m || v < p.v0 - m || v > p.v1 + m) continue;
    uMin = Math.min(uMin, u - m); uMax = Math.max(uMax, u + m); vMin = Math.min(vMin, v - m); vMax = Math.max(vMax, v + m);
  }
  if (uMin === Infinity) return p;
  const area = (q) => Math.max(0, q.u1 - q.u0) * Math.max(0, q.v1 - q.v0);
  return [{ ...p, u1: Math.min(p.u1, uMin) }, { ...p, u0: Math.max(p.u0, uMax) }, { ...p, v1: Math.min(p.v1, vMin) }, { ...p, v0: Math.max(p.v0, vMax) }].reduce((best, q) => (area(q) > area(best) ? q : best));
}

/** Draws them: soft edges, faint furrows, a thin hedge. `cx, cy` is the middle of the tile's top face (shifted by `elevOffset`). */
export function drawFarmFields(ctx, cx, cy, s, plots) {
  if (!plots.length) return;
  const fine = s >= 12;
  const roundRect = (x0, y0, x1, y1, r) => {
    const rr = Math.max(0.001, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
    ctx.beginPath();
    ctx.moveTo(x0 + rr, y0);
    ctx.arcTo(x1, y0, x1, y1, rr);
    ctx.arcTo(x1, y1, x0, y1, rr);
    ctx.arcTo(x0, y1, x0, y0, rr);
    ctx.arcTo(x0, y0, x1, y0, rr);
    ctx.closePath();
  };
  ctx.save();
  hexPath(ctx, cx, cy, s);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(s, s); // everything below is in hex units
  for (const { rot, u0, u1, v0, v1, tone, hedge, along, spacing } of plots) {
    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = tone;
    if (fine) { // a soft edge: a slightly larger, faint copy underneath
      ctx.globalAlpha = 0.22;
      roundRect(u0 - 0.04, v0 - 0.04, u1 + 0.04, v1 + 0.04, 0.15);
      ctx.fill();
    }
    ctx.globalAlpha = 0.9;
    roundRect(u0, v0, u1, v1, 0.11);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (fine) {
      ctx.save();
      roundRect(u0, v0, u1, v1, 0.11);
      ctx.clip();
      ctx.strokeStyle = 'rgba(70,52,24,0.13)';
      ctx.lineWidth = Math.max(0.014, 0.85 / s);
      ctx.beginPath();
      if (along) for (let v = v0 + spacing / 2; v < v1; v += spacing) { ctx.moveTo(u0, v); ctx.lineTo(u1, v); }
      else for (let u = u0 + spacing / 2; u < u1; u += spacing) { ctx.moveTo(u, v0); ctx.lineTo(u, v1); }
      ctx.stroke();
      ctx.restore();
      if (hedge) {
        ctx.strokeStyle = 'rgba(64,98,48,0.5)';
        ctx.lineWidth = Math.max(0.02, 1 / s);
        roundRect(u0, v0, u1, v1, 0.11);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
