// Terrain decorations (DESIGN §7.1): trees, mounds, peaks, tufts, reeds.
// Split out of tiles.js purely to keep files under ARCHITECTURE's ~500-line
// guideline — `drawTileDecor` is re-exported from tiles.js unchanged, so
// nothing outside game/render/ should ever import this file directly.

import {
  TERRAIN_COLORS, ROCK_GREY, shade, mix, rgba,
} from './palette.js';

import { drawMountain } from './mountains.js';
import { clearing } from './clearings.js';
import { treeCrown } from './trees.js';

/** @typedef {import('./tiles.js').Tile} Tile */

// elevOffset is duplicated here (tiny, 5 lines) rather than imported from
// tiles.js, so this file and tiles.js don't form an import cycle (tiles.js
// imports `drawTileDecor` from here).
const ELEV_SKIRT_FRAC = [0, 0.22, 0.34, 0.5];
function elevOffset(tile, s) {
  const lvl = tile && Number.isFinite(tile.elev) ? tile.elev : 0;
  return (ELEV_SKIRT_FRAC[lvl] ?? ELEV_SKIRT_FRAC[1]) * s;
}

// Deterministic RNG derived from the tile's own identity (`i`, `jitter`) so
// decorations never re-roll or swim between frames without needing external
// state. mulberry32: tiny, fast, good enough distribution for placement noise.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rngForTile(tile, salt) {
  const i = tile && Number.isFinite(tile.i) ? tile.i : 0;
  const j = tile && typeof tile.jitter === 'number' ? tile.jitter : 0.5;
  const seed = ((i * 2654435761) ^ Math.floor(j * 1e6) ^ ((salt || 0) * 40503)) >>> 0;
  return mulberry32(seed);
}

function contactShadow(ctx, x, y, rx, ry, alpha) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(8,14,10,${alpha})`);
  g.addColorStop(1, 'rgba(8,14,10,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function treeRound(ctx, x, y, r, rng, tone) {
  contactShadow(ctx, x + r * 0.08, y + r * 0.5, r * 1.05, r * 0.36, 0.3);
  const trunkW = Math.max(1, r * 0.15);
  ctx.fillStyle = shade('#5a3a24', -0.1);
  ctx.fillRect(x - trunkW / 2, y, trunkW, r * 0.5);
  treeCrown(ctx, x, y - r * 0.24, r, shade(tone, (rng() - 0.5) * 0.12), (rng() - 0.5) * 2);
}

// A pine of three tiers, darker than the floor of its wood and lit from the left, so that it stands out from it.
function treePine(ctx, x, y, r, tone, snow = false) {
  contactShadow(ctx, x + r * 0.06, y + r * 0.72, r * 0.85, r * 0.3, 0.28);
  ctx.fillStyle = shade('#4a2f1c', -0.1);
  ctx.fillRect(x - r * 0.08, y + r * 0.35, r * 0.16, r * 0.4);
  const lit = mix(tone, '#173a1e', 0.22), dark = mix(tone, '#12301c', 0.62);
  const tiers = 3;
  for (let k = 0; k < tiers; k++) {
    const w = r * (0.85 - k * 0.22);
    const top = y - r * (0.95 - k * 0.42);
    const bot = y - r * (0.3 - k * 0.42) + r * 0.1;
    for (const [side, color] of [[-1, lit], [1, dark]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + side * w, bot);
      ctx.lineTo(x - side * r * 0.04, bot);
      ctx.closePath();
      ctx.fill();
    }
    if (!snow) continue;
    const at = (side, down) => [x + side * w * down, top + (bot - top) * down]; // on the edge of this tier
    ctx.fillStyle = '#f4f8fc';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(...at(1, 0.5));
    ctx.lineTo(x + w * 0.16, top + (bot - top) * 0.36);
    ctx.lineTo(x - w * 0.12, top + (bot - top) * 0.62);
    ctx.lineTo(x - w * 0.34, top + (bot - top) * 0.52);
    ctx.lineTo(...at(-1, 0.8));
    ctx.closePath();
    ctx.fill();
  }
}

function treePalm(ctx, x, y, r, rng) {
  contactShadow(ctx, x, y + r * 0.15, r * 1.1, r * 0.34, 0.2);
  const lean = (rng() - 0.5) * r * 0.3;
  ctx.strokeStyle = '#7a5a2e';
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.1);
  ctx.quadraticCurveTo(x + lean * 0.6, y - r * 0.35, x + lean, y - r * 0.75);
  ctx.stroke();
  const topX = x + lean;
  const topY = y - r * 0.75;
  const fronds = 5;
  for (let k = 0; k < fronds; k++) {
    const ang = -Math.PI / 2 + (k - (fronds - 1) / 2) * 0.62;
    const fx = topX + Math.cos(ang) * r * 0.85;
    const fy = topY + Math.sin(ang) * r * 0.55;
    ctx.strokeStyle = '#4f8a44';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(ang) * r * 0.5, topY + Math.sin(ang) * r * 0.5 - r * 0.1, fx, fy);
    ctx.stroke();
  }
}

function cactus(ctx, x, y, r, rng) {
  contactShadow(ctx, x, y + r * 0.55, r * 0.55, r * 0.22, 0.2);
  const tone = '#5b8a4f';
  const w = r * 0.32;
  const h = r * 1.1;
  roundRect(ctx, x - w / 2, y - h + r * 0.5, w, h, w * 0.45);
  ctx.fillStyle = tone;
  ctx.fill();
  if (rng() > 0.3) {
    const armY = y - h * 0.55 + r * 0.5;
    const side = rng() > 0.5 ? 1 : -1;
    roundRect(ctx, x + side * w * 0.5, armY - w * 1.1, w * 0.75, w * 1.3, w * 0.35);
    ctx.fillStyle = tone;
    ctx.fill();
  }
  ctx.strokeStyle = rgba('#000000', 0.12);
  ctx.lineWidth = Math.max(1, r * 0.03);
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath();
    ctx.moveTo(x + k * w * 0.28, y - h + r * 0.55);
    ctx.lineTo(x + k * w * 0.28, y + r * 0.4);
    ctx.stroke();
  }
}

// One to three low hills: each a rounded back that grows out of the ground, lit from the upper left, its right flank in shade. (They were a light half-disc over a dark one, and hung in the air like
// flying saucers: PLAN-PHASE26 26E.) Count, size, place and lean come from the tile's own dice, so that a hillside is no wallpaper. `opts.maxMounds`/`opts.scale` let the low-zoom LOD case
// (drawTileDecor) ask for at most one small one; `opts.clear` (clearings.js) keeps them off the road.
function hillMounds(ctx, cx, cy, s, rng, opts = {}) {
  const tone = mix(TERRAIN_COLORS.hills, ROCK_GREY, 0.1);
  const scale = opts.scale ?? 1;
  const n = Math.min(opts.maxMounds ?? 3, 1 + Math.floor(rng() * 3));
  const mirror = rng() < 0.5 ? -1 : 1;
  const mounds = [];
  for (let k = 0; k < n; k++) {
    const dx = mirror * (rng() - 0.32) * 0.76, dy = (rng() - 0.35) * 0.5;
    const r = scale * (0.3 + rng() * 0.26);
    const lean = (rng() - 0.5) * 0.4;
    const at = opts.clear ? opts.clear(dx, dy, r * 0.62) : [dx, dy];
    if (at) mounds.push({ x: cx + at[0] * s, y: cy + (at[1] + r * 0.24) * s, r: r * s, lean });
  }
  for (const { x, y, r, lean } of mounds.sort((a, b) => a.y - b.y)) {
    const h = r * 0.72, tx = x + lean * r;
    contactShadow(ctx, x + r * 0.16, y + r * 0.04, r * 1.2, r * 0.34, 0.2);
    const back = () => { // from the left foot over the top to the right foot, and along the ground back
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.bezierCurveTo(x - r * 0.62, y - h * 0.16, tx - r * 0.5, y - h, tx, y - h);
      ctx.bezierCurveTo(tx + r * 0.5, y - h, x + r * 0.62, y - h * 0.16, x + r, y);
      ctx.quadraticCurveTo(x, y + r * 0.3, x - r, y);
    };
    const g = ctx.createLinearGradient(x - r * 0.5, y - h, x + r * 0.35, y + r * 0.2);
    g.addColorStop(0, shade(tone, 0.2));
    g.addColorStop(0.55, shade(tone, 0.02));
    g.addColorStop(1, shade(tone, -0.16));
    ctx.fillStyle = g;
    back();
    ctx.fill();
    // the flank away from the light, from the top down to the right foot
    ctx.fillStyle = rgba(shade(tone, -0.3), 0.5);
    ctx.beginPath();
    ctx.moveTo(tx, y - h);
    ctx.bezierCurveTo(tx + r * 0.5, y - h, x + r * 0.62, y - h * 0.16, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.6, y + r * 0.12, x + r * 0.34, y + r * 0.13);
    ctx.quadraticCurveTo(tx + r * 0.34, y - h * 0.45, tx, y - h);
    ctx.fill();
  }
}

function grassTufts(ctx, cx, cy, s, rng, tone, count, put) {
  for (let k = 0; k < count; k++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * s * 0.55;
    const h = s * (0.14 + rng() * 0.08);
    const at = put(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.7, 0.14);
    if (!at) continue;
    const [x, y] = at;
    ctx.strokeStyle = shade(tone, -0.2 - rng() * 0.15);
    ctx.lineWidth = Math.max(1, s * 0.045);
    ctx.lineCap = 'round';
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      const tall = b ? 0.66 : 1; // (the outer blades are shorter and hang outward: three alike side by side were a comb)
      ctx.moveTo(x + b * h * 0.12, y + h * 0.28);
      ctx.quadraticCurveTo(x + b * h * 0.16, y - h * tall * 0.35, x + b * h * 0.58, y - h * tall);
      ctx.stroke();
    }
  }
}

function meadowFlowers(ctx, cx, cy, s, rng, count, put) {
  const tones = ['#fff3c4', '#ffe0ee', '#ffffff'];
  for (let k = 0; k < count; k++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * s * 0.5;
    const at = put(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.7, 0.05);
    if (!at) continue;
    const [x, y] = at;
    ctx.fillStyle = tones[k % tones.length];
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.8, s * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
}

function puddle(ctx, px, py, pr, s) {
  ctx.fillStyle = shade(TERRAIN_COLORS.marsh, -0.42);
  ctx.beginPath();
  ctx.ellipse(px, py, pr, pr * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba('#dff2ea', 0.35);
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath();
  ctx.ellipse(px - pr * 0.15, py - pr * 0.1, pr * 0.5, pr * 0.22, 0.3, 0, Math.PI);
  ctx.stroke();
}

function marshDecor(ctx, cx, cy, s, rng, put) {
  // Puddle.
  const pr = s * 0.3;
  const pool = put(cx + (rng() - 0.5) * s * 0.5, cy + (rng() - 0.5) * s * 0.4, 0.26);
  if (pool) puddle(ctx, pool[0], pool[1], pr, s);
  // Reeds.
  const clumps = 3;
  for (let c = 0; c < clumps; c++) {
    const ang = rng() * Math.PI * 2;
    const dist = s * (0.3 + rng() * 0.3);
    const at = put(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.7 - s * 0.12, 0.24); // (their middle: they stand on the ground below it)
    if (!at) continue;
    const x = at[0], y = at[1] + s * 0.12;
    for (let b = 0; b < 3; b++) {
      const lean = (rng() - 0.5) * s * 0.22;
      const h = s * (0.32 + rng() * 0.16);
      ctx.strokeStyle = shade('#5f7a4a', -0.05 * b);
      ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + b * s * 0.06 - s * 0.06, y + s * 0.1);
      ctx.quadraticCurveTo(x + lean * 0.6, y - h * 0.6, x + lean, y - h);
      ctx.stroke();
    }
  }
}

// Low waves of sand: a lit back and its shaded foot, here and there on the tile (three lines straight across it, and across its road, before PLAN-PHASE26 26H).
function dunes(ctx, cx, cy, s, rng, tone, put) {
  for (let k = 0; k < 4; k++) {
    const w = 0.2 + rng() * 0.16;
    const at = put(cx + (rng() - 0.5) * s * 0.9, cy + (k - 1.5) * s * 0.3 + (rng() - 0.5) * s * 0.1, 0.12);
    if (!at) continue;
    const [x, y] = at;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, s * 0.045);
    for (const [dy, light] of [[0.05, -0.13], [0, 0.14]]) {
      ctx.strokeStyle = shade(tone, light);
      ctx.beginPath();
      ctx.moveTo(x - w * s, y + dy * s);
      ctx.quadraticCurveTo(x - w * s * 0.1, y + (dy - 0.13) * s, x + w * s, y + dy * s);
      ctx.stroke();
    }
  }
}

// Snow country: one to three drifts, no two tiles alike, and on one tile in three a pine or two under snow (26H: every tile had the same two drifts, and they lay on the road).
function snowDrifts(ctx, cx, cy, s, rng, put, fine) {
  const n = 1 + Math.floor(rng() * 3);
  for (let k = 0; k < n; k++) {
    const r = 0.16 + rng() * 0.18;
    const at = put(cx + (rng() - 0.5) * s * 0.9, cy + (rng() - 0.4) * s * 0.8, r * 0.7);
    if (!at) continue;
    const [x, y] = at, w = r * s;
    ctx.fillStyle = 'rgba(122,146,176,0.34)'; // its shade, on the side away from the light
    ctx.beginPath();
    ctx.ellipse(x + w * 0.16, y + w * 0.03, w, w * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbfdff';
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w * 0.6, y - w * 0.1, x - w * 0.5, y - w * 0.52, x - w * 0.05, y - w * 0.5);
    ctx.bezierCurveTo(x + w * 0.4, y - w * 0.48, x + w * 0.55, y - w * 0.06, x + w, y);
    ctx.quadraticCurveTo(x, y + w * 0.2, x - w, y);
    ctx.fill();
  }
  const pines = rng() < 0.34 ? 1 + Math.floor(rng() * 2) : 0;
  for (let k = 0; k < pines; k++) {
    const r = 0.3 + rng() * 0.1;
    const at = put(cx + (rng() - 0.5) * s * 0.8, cy + (rng() - 0.5) * s * 0.6, r * 0.5);
    if (at && (fine || k === 0)) treePine(ctx, at[0], at[1], s * r, TERRAIN_COLORS.pine, true);
  }
}

function beachSpecks(ctx, cx, cy, s, rng, count) {
  for (let k = 0; k < count; k++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * s * 0.55;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist * 0.7;
    ctx.fillStyle = rgba('#8a7a5a', 0.35);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, s * 0.03), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Terrain decorations: trees, mounds, peaks, tufts, reeds — DESIGN §7.1.
 * Deterministic from `tile.jitter`/`tile.i` unless an `rng` (0-arg → 0..1
 * function) is supplied. Sits on the raised top face (shifted by `elevOffset`).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Tile} tile
 * @param {number} cx
 * @param {number} cy
 * @param {number} s
 * @param {() => number} [rng]
 * @param {number} [peaks] what stands on a mountain tile (mountains.js rangePlan)
 * @param {object[]} [plots] the tile's farmland (fields.js farmPlots)
 */
export function drawTileDecor(ctx, tile, cx, cy, s, rng, peaks, plots) {
  const topCy = cy - elevOffset(tile, s);
  const r = rngForTile(tile, 1);
  const roll = rng || r;
  // LOD: keep the world-overview zoom calm (DESIGN 7.6 "elegant, not busy");
  // only bloom into full detail once tiles are big enough to show it off.
  // Mountains are exempt — a range must read at a glance even at s≈13.
  const lod = s >= 26 ? 2 : s >= 17 ? 1 : 0;
  const clear = clearing(tile, plots);
  const put = (x, y, r) => { const at = clear((x - cx) / s, (y - topCy) / s, r); return at && [cx + at[0] * s, topCy + at[1] * s]; }; // the same in pixels; `r` in hex sizes

  switch (tile.terrain) {
    case 'forest': {
      const n = lod === 2 ? 4 + Math.floor(roll() * 3) : lod === 1 ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + roll() * 0.8;
        const dist = roll() * s * 0.52;
        const r = 0.36 + roll() * 0.13;
        const at = put(cx + Math.cos(ang) * dist, topCy + Math.sin(ang) * dist * 0.7 - s * 0.1, r * 0.5);
        if (at) treeRound(ctx, at[0], at[1], s * r, roll, TERRAIN_COLORS.forest);
      }
      break;
    }
    case 'pine': {
      const n = lod === 2 ? 4 + Math.floor(roll() * 3) : lod === 1 ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + roll() * 0.8;
        const dist = roll() * s * 0.52;
        const r = 0.37 + roll() * 0.12;
        const at = put(cx + Math.cos(ang) * dist, topCy + Math.sin(ang) * dist * 0.7 - s * 0.05, r * 0.5);
        if (at) treePine(ctx, at[0], at[1], s * r, TERRAIN_COLORS.pine);
      }
      break;
    }
    case 'hills':
      // Calm at overview (DESIGN feedback): at most one small mound, and
      // only on half of the tiles, instead of every hill hex getting the
      // same full mound cluster — a hilly stretch of country should read
      // as gentle high ground, not a repeating pattern.
      if (lod === 0) {
        if (roll() < 0.5) hillMounds(ctx, cx, topCy, s, roll, { maxMounds: 1, scale: 0.7, clear });
      } else {
        hillMounds(ctx, cx, topCy, s, roll, { clear });
      }
      break;
    case 'mountain':
      drawMountain(ctx, cx, topCy, s, roll, peaks);
      break;
    case 'grass':
      if (lod >= 1) grassTufts(ctx, cx, topCy, s, roll, TERRAIN_COLORS.grass, lod === 2 ? 3 : 2, put);
      break;
    case 'meadow':
      if (lod >= 1) {
        grassTufts(ctx, cx, topCy, s, roll, TERRAIN_COLORS.meadow, lod === 2 ? 2 : 1, put);
        meadowFlowers(ctx, cx, topCy, s, roll, lod === 2 ? 4 : 2, put);
      }
      break;
    case 'savanna':
      if (lod >= 1) grassTufts(ctx, cx, topCy, s, roll, '#a89354', 2, put);
      if (lod === 2 && roll() > 0.55) { const at = put(cx + (roll() - 0.5) * s * 0.3, topCy - s * 0.1, 0.33); if (at) treePalm(ctx, at[0], at[1] + s * 0.25, s * 0.5, roll); }
      break;
    case 'desert':
      if (lod === 2) dunes(ctx, cx, topCy, s, roll, TERRAIN_COLORS.desert, put);
      if (lod >= 1 && roll() > 0.45) { const at = put(cx + (roll() - 0.5) * s * 0.3, topCy + s * 0.2, 0.3); if (at) cactus(ctx, at[0], at[1], s * 0.55, roll); }
      break;
    case 'marsh':
      if (lod >= 1) marshDecor(ctx, cx, topCy, s, roll, put);
      break;
    case 'snow':
      if (lod >= 1) snowDrifts(ctx, cx, topCy, s, roll, put, lod === 2);
      break;
    case 'beach':
      if (lod === 2) beachSpecks(ctx, cx, topCy, s, roll, 3);
      break;
    default:
      break;
  }
}
