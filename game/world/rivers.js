// River flow simulation: 4-7 sources on high ground, steepest descent to
// water. Split out of terrain.js purely to keep that file's size down.

import { offsetToAxial, hexDistance } from '../core/hex.js';
import { createNoise2D } from '../core/noise.js';
import { hash32 } from '../core/rng.js';
import { RIVERS } from '../config/world.js';
import { neighborIndices } from './terrain.js';

const OPPOSITE = [3, 4, 5, 0, 1, 2]; // DIRS index -> its opposite direction

/**
 * PLAN-PHASE26 26B, only for realms begun since (`shore`): every river comes from high ground and reaches the sea, a lake or another river, and runs out over the shore. Before,
 * three in ten ended in a dip on dry land. It falls by the steepest way as long as there is one; out of a dip it takes the way that climbs least. It keeps off the
 * mountains and off its own course.
 * @returns {Int32Array} as computeRivers; the last tile's bit toward the water has no answer from the other side
 */
export function riversToTheWater(rng, terrain, shapedElev, land, mainLandmass, cols, rows) {
  const n = cols * rows;
  const river = new Int32Array(n);
  const dry = (i) => mainLandmass[i] && terrain[i] !== 'mountain';
  const around = (i) => neighborIndices(i, cols, rows);
  const mouthOf = (i, from) => { // the water beside it, straight on if it can be
    const out = around(i).filter((e) => !land[e.index]);
    if (!out.length) return -1;
    const back = around(i).find((e) => e.index === from);
    const turn = (d) => { const a = Math.abs(d - (back ? OPPOSITE[back.dir] : 0)); return Math.min(a, 6 - a); };
    return out.sort((a, b) => turn(a.dir) - turn(b.dir) || a.dir - b.dir)[0].dir;
  };
  const wander = createNoise2D(hash32(rng.int(0, 0x7fffffff), 'river-tiebreak'));
  const height = (i) => shapedElev[i] + wander((i % cols) * 0.9, Math.floor(i / cols) * 0.9) * RIVERS.wander;

  /** The course from `source` to the first tile beside the water or on another river; null when there is none. */
  function course(source) {
    const path = [source];
    const own = new Set(path);
    const done = (i) => river[i] !== 0 || around(i).some((e) => !land[e.index]);
    while (!done(path[path.length - 1])) {
      const cur = path[path.length - 1];
      const clear = (i) => !own.has(i) && around(i).every((e) => e.index === cur || !own.has(e.index));
      const down = around(cur).filter((e) => dry(e.index) && clear(e.index) && height(e.index) < height(cur)).sort((a, b) => height(a.index) - height(b.index))[0];
      const way = down ? [down.index] : outOfTheDip(cur, done, clear);
      if (!way) return null;
      for (const i of way) { path.push(i); own.add(i); }
    }
    return path;
  }

  /** The least climb from `start` to a tile that is `done`, or to one lower than the dip itself. */
  function outOfTheDip(start, done, clear) {
    const cost = new Map([[start, 0]]);
    const from = new Map();
    const open = [start];
    const closed = new Set();
    while (open.length) {
      let k = 0;
      for (let j = 1; j < open.length; j++) if (cost.get(open[j]) < cost.get(open[k])) k = j;
      const cur = open.splice(k, 1)[0];
      closed.add(cur);
      if (cur !== start && (done(cur) || height(cur) < height(start))) {
        const way = [];
        for (let i = cur; i !== start; i = from.get(i)) way.unshift(i);
        return way;
      }
      for (const { index } of around(cur)) {
        if (closed.has(index) || !dry(index) || !clear(index)) continue;
        const c = cost.get(cur) + 1 + RIVERS.climb * Math.max(0, height(index) - height(cur));
        if (c < (cost.get(index) ?? Infinity)) { if (!cost.has(index)) open.push(index); cost.set(index, c); from.set(index, cur); }
      }
    }
    return null;
  }

  const high = [];
  for (let i = 0; i < n; i++) if (dry(i)) high.push(i);
  high.sort((a, b) => shapedElev[b] - shapedElev[a]);
  const count = rng.int(...RIVERS.count);
  const at = (i) => offsetToAxial(i % cols, Math.floor(i / cols));
  const apart = (i, j) => hexDistance(at(i).q, at(i).r, at(j).q, at(j).r) >= Math.max(cols, rows) * RIVERS.spacing;
  const sources = [];
  for (const source of high.slice(0, Math.floor(high.length * RIVERS.highShare))) {
    if (sources.length >= count) break;
    if (river[source] || !sources.every((s) => apart(s, source))) continue;
    const path = course(source);
    if (!path || path.length < RIVERS.minTiles) continue;
    sources.push(source);
    const joins = river[path[path.length - 1]] !== 0;
    for (let k = 1; k < path.length; k++) {
      const { dir } = around(path[k - 1]).find((e) => e.index === path[k]);
      river[path[k - 1]] |= 1 << dir;
      river[path[k]] |= 1 << OPPOSITE[dir];
    }
    if (!joins) river[path[path.length - 1]] |= 1 << mouthOf(path[path.length - 1], path[path.length - 2]);
  }
  return river;
}

/** 4-7 rivers flowing by steepest descent from high passable ground to water. */
export function computeRivers(rng, terrain, elev, shapedElev, mainLandmass, cols, rows) {
  const n = cols * rows;
  const river = new Int32Array(n);
  const tieBreak = createNoise2D(hash32(rng.int(0, 0x7fffffff), 'river-tiebreak'));

  const candidates = [];
  for (let i = 0; i < n; i++) {
    if (mainLandmass[i] && terrain[i] !== 'mountain' && elev[i] >= 1 && shapedElev[i] > 0) candidates.push(i);
  }
  candidates.sort((a, b) => shapedElev[b] - shapedElev[a]);
  const highGround = candidates.slice(0, Math.max(1, Math.floor(candidates.length * 0.25)));

  const axialOf = (i) => {
    const row = Math.floor(i / cols);
    return offsetToAxial(i - row * cols, row);
  };

  const sourceCount = Math.min(highGround.length, rng.int(4, 7));
  const sources = [];
  // Spread sources out rather than clustering: greedily pick from highGround
  // (already sorted by elevation) while skipping anything too close to a
  // source already chosen.
  const minSpacing = Math.max(cols, rows) * 0.12;
  for (const i of highGround) {
    if (sources.length >= sourceCount) break;
    const a = axialOf(i);
    const tooClose = sources.some((s) => {
      const b = axialOf(s);
      return hexDistance(a.q, a.r, b.q, b.r) < minSpacing;
    });
    if (!tooClose) sources.push(i);
  }

  for (const source of sources) {
    let cur = source;
    const visited = new Set([cur]);
    for (let step = 0; step < cols + rows; step++) {
      if (!mainLandmass[cur] || terrain[cur] === 'deep' || terrain[cur] === 'ocean' || terrain[cur] === 'shallows') break;
      const options = neighborIndices(cur, cols, rows).filter((e) => mainLandmass[e.index] && !visited.has(e.index));
      if (options.length === 0) break;
      let bestDir = -1, bestIdx = -1, bestScore = Infinity;
      for (const { dir, index: nb } of options) {
        const score = shapedElev[nb] + tieBreak(nb * 0.37, dir * 0.51) * 1e-3;
        if (score < bestScore) {
          bestScore = score;
          bestDir = dir;
          bestIdx = nb;
        }
      }
      if (bestIdx === -1 || shapedElev[bestIdx] >= shapedElev[cur] + 0.02) break; // local minimum: river ends here
      river[cur] |= 1 << bestDir;
      river[bestIdx] |= 1 << OPPOSITE[bestDir];
      visited.add(bestIdx);
      cur = bestIdx;
    }
  }
  return river;
}
