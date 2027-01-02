// PLAN-PHASE26 26D: a range has summits, ridges and foothills. Every mountain tile used to carry the same one to three tents, a long range looked like a camp in rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rangePlan, drawMountain, SUMMIT, RIDGE, FOOT } from '../render/mountains.js';
import { LAND_REACH } from '../render/terrainCache.js';
import { elevOffset, drawTileDecor } from '../render/tiles.js';
import { generateWorld } from '../world/generate.js';
import { neighborIndices } from '../world/terrain.js';
import { bakedAround } from './baked.helpers.js';

const NE = 1, NW = 2;
const around = (w, i) => neighborIndices(i, w.cols, w.rows).map((e) => ({ dir: e.dir, t: w.tiles[e.index] }));
const isRock = (t) => t.terrain === 'mountain';

/** Every corner that is drawn, and the highest one of each shape. */
function corners(draw) {
  const pts = [];
  const shapes = [];
  const grad = () => ({ addColorStop() {} });
  const ctx = new Proxy({ createRadialGradient: grad, createLinearGradient: grad, moveTo(x, y) { pts.push([x, y]); shapes.push([[x, y]]); }, lineTo(x, y) { pts.push([x, y]); shapes[shapes.length - 1].push([x, y]); } }, { get: (o, k) => (k in o ? o[k] : () => {}) });
  draw(ctx);
  return { pts, shapes };
}
/** Dice that can be thrown again: a fixed row of numbers for every n. */
const dice = (n) => { let a = (n + 1) * 7919; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };

test('every mountain tile has its place in the range; summits stand apart, among mountains, and never with open land behind them', () => {
  const count = { [SUMMIT]: 0, [RIDGE]: 0, [FOOT]: 0 };
  let rock = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const w = generateWorld(seed, { shore: true });
    const plan = rangePlan(w);
    assert.deepEqual([...plan.keys()], w.tiles.filter(isRock).map((t) => t.i));
    for (const [i, kind] of plan) {
      rock += 1;
      count[kind] += 1;
      if (kind !== SUMMIT) continue;
      const near = around(w, i);
      assert.ok(near.every((n) => plan.get(n.t.i) !== SUMMIT), `seed ${seed}, tile ${i}: two summits side by side`);
      assert.ok(near.filter((n) => isRock(n.t)).length >= 4, `seed ${seed}, tile ${i}: a summit at the foot of the range`);
      for (const d of [NE, NW]) assert.ok(isRock(near.find((n) => n.dir === d).t), `seed ${seed}, tile ${i}: it would hide a road or a settlement behind it`);
    }
  }
  const share = (k) => count[k] / rock;
  assert.ok(share(SUMMIT) > 0.05 && share(SUMMIT) < 0.15 && share(RIDGE) > 0.25 && share(FOOT) > 0.25, `summits ${share(SUMMIT).toFixed(2)}, ridges ${share(RIDGE).toFixed(2)}, foothills ${share(FOOT).toFixed(2)}`);
});

test('a summit stands well above everything beside it; whatever the dice, no peak reaches beyond the land that a part of the map is painted with', () => {
  const S = 10, lift = elevOffset({ elev: 3 }, S);
  const high = { [SUMMIT]: [], [RIDGE]: [], [FOOT]: [] };
  const looks = new Set();
  for (const kind of [SUMMIT, RIDGE, FOOT]) {
    for (let n = 0; n < 400; n++) {
      const { pts, shapes } = corners((ctx) => drawMountain(ctx, 0, -lift, S, dice(n), kind));
      const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]);
      high[kind].push((-Math.min(...y) - lift) / S);
      const [top, flank, foot] = shapes[0]; // the lit side of its first peak
      if (n < 50) looks.add(`${kind} ${((flank[1] - top[1]) / (foot[1] - top[1])).toFixed(6)}`);
      assert.ok(-Math.min(...y) < LAND_REACH.up * S && Math.max(...y) < LAND_REACH.down * S, `${kind}/${n}: ${Math.min(...y)}..${Math.max(...y)}`);
      assert.ok(-Math.min(...x) < LAND_REACH.left * S && Math.max(...x) < LAND_REACH.right * S, `${kind}/${n}: ${Math.min(...x)}..${Math.max(...x)}`);
    }
  }
  assert.ok(Math.min(...high[SUMMIT]) > Math.max(...high[RIDGE]) && Math.min(...high[SUMMIT]) > 1.35 * Math.max(...high[FOOT]), Object.entries(high).map(([k, v]) => `${k}: ${Math.min(...v).toFixed(2)}..${Math.max(...v).toFixed(2)}`).join(', '));
  assert.equal(looks.size, 150, 'no two have the same outline');
});

test('the same mountain at every size of the map, and on the map the one that the plan gives', async (t) => {
  const tile = { i: 77, jitter: 0.31, elev: 3, terrain: 'mountain' };
  const at = (s, kind) => corners((ctx) => drawTileDecor(ctx, tile, 0, 0, s, undefined, kind)).pts.map((p) => p.map((v) => v / s));
  for (const kind of [SUMMIT, RIDGE, FOOT]) {
    const [small, large] = [at(13, kind), at(64, kind)];
    assert.equal(small.length, large.length);
    assert.ok(small.every((p, k) => Math.hypot(p[0] - large[k][0], p[1] - large[k][1]) < 1e-9), 'it would change its shape when the map is zoomed');
  }
  const top = (kind) => Math.min(...at(20, kind).map((p) => p[1]));
  assert.ok(top(SUMMIT) < top(RIDGE) && top(RIDGE) < top(FOOT));

  const world = generateWorld(15, { shore: true }); // a range of 46 tiles
  const summit = world.tiles[[...rangePlan(world)].find(([, kind]) => kind === SUMMIT)[0]];
  const faces = (await bakedAround(t, world, summit.x, summit.y)).flat().filter((d) => d.kind === 'fill' && d.pts.length === 6 && Math.abs(d.pts[3][1] - d.pts[0][1]) > 1e-6); // (a hex has its fourth corner right under its first)
  const tall = Math.max(...faces.map((d) => { const y = d.pts.map((p) => p[2]); return Math.max(...y) - Math.min(...y); }));
  assert.ok(tall > 1.85 * 45, `the tallest face on the map: ${(tall / 45).toFixed(2)} hex sizes`);
});
