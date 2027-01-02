// Mountains (DESIGN §7.1, PLAN-PHASE26 26D): a range with summits, ridges and foothills. Every mountain tile used to carry the same one to three tents, so a long range looked like a camp in rows.
// `rangePlan(world)` says once per world what stands on each tile; `drawMountain` draws it. Pure drawing, all in hex sizes; nothing of it is in the world or in a save.
import { DIRS } from '../core/hex.js';
import { TERRAIN_COLORS, SNOWCAP_COLOR, shade, mix, rgba } from './palette.js';

/** What stands on a tile. SUMMIT: one great peak with its snow; RIDGE: a peak with a lower one beside it; FOOT: low rocks without snow. */
export const SUMMIT = 3, RIDGE = 2, FOOT = 1;

// [x, y] where a peak stands on its tile, how high (hex sizes), how much of it is snow; each moved and scaled a little by the tile's own dice
const PEAKS = Object.freeze({
  [SUMMIT]: [[[0.02, 0.06, 2.05, 0.42], [0.46, 0.3, 0.8, 0], [-0.5, 0.32, 0.66, 0]], [[-0.04, 0.04, 2.12, 0.44], [-0.48, 0.26, 0.9, 0]], [[0.1, 0.06, 1.95, 0.4], [-0.42, 0.24, 1.05, 0.16], [0.42, 0.38, 0.55, 0]]],
  [RIDGE]: [[[-0.18, 0.0, 1.4, 0.32], [0.34, 0.24, 0.85, 0]], [[0.2, -0.04, 1.3, 0.3], [-0.34, 0.18, 1.0, 0.12], [0.1, 0.4, 0.5, 0]], [[0.02, 0.08, 1.5, 0.34], [0.5, 0.3, 0.6, 0]]],
  [FOOT]: [[[-0.3, 0.0, 0.85, 0], [0.26, 0.1, 1.0, 0.1], [-0.04, 0.34, 0.6, 0]], [[0.3, -0.06, 0.8, 0], [-0.24, 0.14, 0.95, 0], [0.34, 0.34, 0.5, 0]], [[-0.02, 0.0, 1.05, 0.12], [-0.44, 0.26, 0.6, 0], [0.42, 0.28, 0.7, 0]]],
});
const WANDER = Object.freeze({ x: 0.14, y: 0.08, h: 0.16 }); // how far the dice move a peak, and change its height

/** A number of a tile's own in [0, 1). */
function diceOf(i) {
  let t = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/**
 * What stands on every mountain tile of a world. A summit is the tile with the highest number among its mountain neighbours, so no two stand side by side and no rows form. It needs mountains
 * round it, and behind it (north): a great peak would hide what stands there, a road or a settlement.
 * @param {{ tiles: object[], cols: number, rows: number }} world
 * @returns {Map<number, number>} tile index -> SUMMIT | RIDGE | FOOT
 */
export function rangePlan(world) {
  const { tiles, cols, rows } = world;
  const at = (t, { q, r }) => {
    const row = t.r + r, col = t.q + q + (row - (row & 1)) / 2;
    return row >= 0 && row < rows && col >= 0 && col < cols ? tiles[row * cols + col] : null;
  };
  const isRock = (t) => !!t && t.terrain === 'mountain';
  const plan = new Map();
  for (const t of tiles) {
    if (!isRock(t)) continue;
    const round = DIRS.map((d) => at(t, d));
    const rock = round.filter(isRock);
    const open = !isRock(round[1]) || !isRock(round[2]); // NE, NW
    const over = rock.filter((n) => diceOf(n.i) > diceOf(t.i)).length; // how many neighbours outrank it
    plan.set(t.i, over === 0 && rock.length >= 4 && !open ? SUMMIT : rock.length <= 1 || over * 2 <= rock.length ? RIDGE : FOOT);
  }
  return plan;
}

function fillPoly(ctx, pts, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
  ctx.fill();
}

/** One peak on its foot line `y`: a lit and a shaded side with a broken ridge between them, uneven flanks, and snow with a ragged edge. Always takes the same number of dice. */
function peak(ctx, x, y, h, snow, s, rng) {
  const r = Array.from({ length: 10 }, rng);
  const high = Math.min(1, h / (s * 2)); // a high peak is steep, grey and light; a low one broad and brown
  const w = Math.min(s * 1.15, h * (0.7 - 0.18 * high + 0.1 * r[0]));
  const rock = shade(mix(mix(TERRAIN_COLORS.mountain, '#8a7458', 0.34), '#9a958f', high * 0.45), (r[1] - 0.5) * 0.07);
  const top = [x + (r[2] - 0.5) * 0.3 * w, y - h];
  const left = [x - w * (0.4 + 0.14 * r[3]), y - h * (0.38 + 0.16 * r[4])], right = [x + w * (0.4 + 0.14 * r[5]), y - h * (0.36 + 0.16 * r[6])];
  const footL = [x - w, y + h * 0.01], footR = [x + w * 1.04, y - h * 0.01], foot = [x + w * (0.3 * r[7] - 0.08), y + h * 0.09];
  const bend = [x + w * (0.16 * r[8] - 0.02), y - h * 0.6], bend2 = [x - w * (0.02 + 0.14 * r[9]), y - h * 0.3];
  fillPoly(ctx, [top, left, footL, foot, bend2, bend], shade(rock, 0.16));
  fillPoly(ctx, [top, right, footR, foot, bend2, bend], shade(rock, -0.27));
  fillPoly(ctx, [left, footL, [x - w * 0.34, y + h * 0.05], [x - w * 0.24, y - h * 0.26]], rgba(shade(rock, -0.06), 0.75)); // a second face on either side
  fillPoly(ctx, [right, [x + w * 0.24, y - h * 0.3], [x + w * 0.42, y + h * 0.03], footR], rgba(shade(rock, -0.14), 0.7));
  if (!snow) return;
  const on = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const k = snow / 0.6; // (the shoulders lie about 0.6 of the height below the top)
  const edgeL = on(top, left, Math.min(1, k * (0.9 + 0.3 * r[4]))), edgeR = on(top, right, Math.min(1, k * (0.8 + 0.3 * r[6]))), mid = on(top, bend, Math.min(1, k * 1.05));
  const between = (a, b, up) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - up];
  fillPoly(ctx, [top, edgeL, between(edgeL, mid, h * 0.06), mid], SNOWCAP_COLOR);
  fillPoly(ctx, [top, mid, between(mid, edgeR, h * 0.05), edgeR], '#c3ccd6');
}

/**
 * The mountains of one tile, standing on its raised top face.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx @param {number} cy the top face's centre
 * @param {number} s hex size
 * @param {() => number} rng the tile's own dice: the same at every size
 * @param {number} [kind] from rangePlan; RIDGE where there is no plan (a tile drawn by itself)
 */
export function drawMountain(ctx, cx, cy, s, rng, kind = RIDGE) {
  const layouts = PEAKS[kind];
  const peaks = layouts[Math.floor(rng() * layouts.length)].map(([x, y, h, snow]) => ({
    x: cx + (x + (rng() - 0.5) * 2 * WANDER.x) * s, y: cy + (y + (rng() - 0.5) * 2 * WANDER.y) * s, h: s * h * (1 + (rng() - 0.5) * WANDER.h), snow,
  })).sort((a, b) => a.y - b.y); // the nearer one stands before the farther one

  // scree: darker ground that feathers out, so that the rock grows out of the land
  const g = ctx.createRadialGradient(cx, cy + s * 0.1, 0, cx, cy + s * 0.1, s * 1.05);
  const scree = shade(mix(TERRAIN_COLORS.mountain, '#8a7458', 0.3), -0.2);
  g.addColorStop(0, rgba(scree, 0.55));
  g.addColorStop(1, rgba(scree, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.1, s * 1.05, 0, Math.PI * 2);
  ctx.fill();
  for (const p of peaks) peak(ctx, p.x, p.y, p.h, p.snow, s, rng);
}
