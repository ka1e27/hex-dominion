// PLAN-PHASE26 26F-26H: fields lie on open ground beside the road, what grows wild keeps off them, hay and hedges belong to a field, trees are seen against the floor of their wood, and snow lies in fields in the far north.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { neighborIndices } from '../world/terrain.js';
import { createProsperityPlan } from '../world/prosperityPlan.js';
import { farmPlots } from '../render/fields.js';
import { courses, intoPlot } from '../render/clearings.js';
import { drawTileDecor, elevOffset } from '../render/tiles.js';
import { drawProsperityGround, groundOf } from '../render/prosperityDecor.js';
import { treeCrown } from '../render/trees.js';
import { TERRAIN_COLORS } from '../render/palette.js';
import { recorder } from './baked.helpers.js';

const S = 40;
const worlds = [1, 7, 12, 15].map((seed) => generateWorld(seed, { shore: true }));
const isFarm = (w, t) => t.land && t.elev === 1 && t.settlement < 0 && t.terrain !== 'snow'
  && neighborIndices(t.i, w.cols, w.rows).some((n) => ['hamlet', 'village', 'town'].includes(w.settlements[w.tiles[n.index].settlement]?.type));
const farms = worlds.flatMap((w) => w.tiles.filter((t) => isFarm(w, t)).map((t) => ({ t, plots: farmPlots(t.i + 1, t) })));
const COVERED = ['forest', 'pine', 'marsh', 'desert'];

/** What was drawn on a tile whose top face has its middle at 0, 0: the recorder, its ellipses as [x, y, rx] and its trunks as [x, y], in hex sizes. */
function drawnOn(tile, draw) {
  const ctx = recorder(), ellipses = [], trunks = [], at = (x, y) => [x / S, (y + elevOffset(tile, S)) / S];
  Object.assign(ctx, { translate() {}, scale() {}, arcTo() {}, fillRect(x, y, w) { trunks.push(at(x + w / 2, y)); }, ellipse(x, y, rx) { ellipses.push({ at: at(x, y), rx: rx / S, color: ctx.fillStyle }); } });
  draw(ctx);
  return { ctx, ellipses, trunks, at };
}

test('a field lies beside the road and the river, on its own tile, and is no scrap; on covered ground there is one at most, and none beside a road', () => {
  let open = 0, tilled = 0, wood = 0, cleared = 0;
  for (const { t, plots } of farms) {
    const covered = COVERED.includes(t.terrain), lanes = t.road || t.river ? courses(t) : [];
    if (covered) { assert.ok(plots.length <= (lanes.length ? 0 : 1), `${t.terrain} ${t.i}: ${plots.length} fields`); if (!lanes.length) { wood += 1; cleared += plots.length; } } else { open += 1; tilled += plots.length ? 1 : 0; }
    for (const p of plots) {
      assert.ok((p.u1 - p.u0) * (p.v1 - p.v0) >= 0.1, `tile ${t.i}: a scrap`);
      for (const [x, y, half] of lanes) assert.ok(intoPlot(p, x, y, half)[0] <= 0.001, `tile ${t.i}: a field under its road or river`);
      for (const u of [p.u0, p.u1]) for (const v of [p.v0, p.v1]) assert.ok(Math.hypot(u, v) < 1, `tile ${t.i}: over its edge`);
    }
  }
  assert.ok(open > 200 && tilled / open > 0.8, `fields on ${tilled} of ${open} open tiles beside a village`);
  assert.ok(wood > 80 && cleared / wood > 0.7, `and on ${cleared} of ${wood} covered ones without a road`);
});

test('no tree and no pool stands on a field, and a wood with a field in it is still a wood', () => {
  let trees = 0, pools = 0;
  for (const { t, plots } of farms) {
    if (!plots.length || !['forest', 'pine', 'marsh'].includes(t.terrain)) continue;
    const { trunks, ellipses } = drawnOn(t, (ctx) => drawTileDecor(ctx, t, 0, 0, S, undefined, undefined, plots));
    if (t.terrain === 'marsh') { for (const e of ellipses.slice(0, 1)) { pools += 1; assert.ok(intoPlot(plots[0], ...e.at, 0.1)[0] <= 0, `marsh ${t.i}: a pool on the field`); } continue; }
    assert.ok(trunks.length >= 3, `${t.terrain} ${t.i}: ${trunks.length} trees`);
    for (const [x, y] of trunks) { trees += 1; assert.ok(intoPlot(plots[0], x, y - 0.1, 0.1)[0] <= 0, `${t.terrain} ${t.i}: a tree on the field`); }
  }
  assert.ok(trees > 200 && pools > 10, `${trees} trees, ${pools} pools`);
});

test('a prosperous farm: haystacks and hedges belong to its fields, an orchard takes the place of field and wood, and nothing grows or lies under a building', () => {
  let hay = 0, hedges = 0, orchards = 0, houses = 0;
  for (const w of worlds) {
    const plan = createProsperityPlan(w);
    for (const t of w.tiles) {
      const info = plan.info(t.i);
      if (!info) continue;
      assert.ok(!(info.farm && t.terrain === 'snow'), 'nothing ripens in the snow');
      const fields = isFarm(w, t) ? farmPlots(t.i + 1, t) : [], { plots, taken, wild } = groundOf(fields, 3, info);
      assert.deepEqual(groundOf(fields, 0, info), { plots: fields, taken: fields, wild: true }, 'a poor region has its fields alone');
      if (info.orchard) { orchards += 1; assert.deepEqual([plots.length, wild], [0, false]); }
      for (const at of [...(info.cottages || []), ...(info.market ? [info.market] : []), ...(info.windmill ? [{ dx: 0, dy: 0 }] : [])]) {
        houses += 1;
        assert.ok(taken.some((p) => intoPlot(p, at.dx, at.dy - 0.05, 0)[0] >= 0), `tile ${t.i}: the ground of a building is taken`);
        assert.ok(plots.every((p) => intoPlot(p, at.dx, at.dy - 0.05, 0.1)[0] <= 0), `tile ${t.i}: a field under a building`);
      }
      if (!info.farm || info.orchard) continue;
      const { ctx, ellipses, at } = drawnOn(t, (c) => drawProsperityGround(c, t, 0, 0, S, 3, info, plots));
      const stacks = ellipses.filter((e) => Math.abs(e.rx - 0.16) < 1e-6);
      assert.equal(stacks.length, plots.length ? info.hay : 0);
      for (const e of stacks) { hay += 1; assert.ok(plots.some((p) => intoPlot(p, ...e.at, 0)[0] >= 0), `tile ${t.i}: a haystack beside the field`); }
      if (info.hedge && plots.length) {
        hedges += 1;
        const leaves = ctx.drawn.filter((d) => d.color === '#4c7c3d').map((d) => at(d.pts[0][1], d.pts[0][2]));
        assert.ok(leaves.length >= 3 && leaves.every(([x, y]) => plots.some((p) => Math.abs(intoPlot(p, x, y, 0)[0]) < 0.06)), `tile ${t.i}: a hedge that follows no field`);
        const long = Math.max(...plots.map((p) => Math.max(p.u1 - p.u0, p.v1 - p.v0))), [a, b] = [leaves[0], leaves.at(-1)];
        assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5 * long, `tile ${t.i}: along its short side`);
      }
    }
  }
  assert.ok(hay > 100 && hedges > 20 && orchards > 20 && houses > 20, `${hay} haystacks, ${hedges} hedges, ${orchards} orchards, ${houses} buildings`);
});

const light = (c) => { const [r, g, b] = c.startsWith('#') ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : c.match(/\d+/g).map(Number); return 0.3 * r + 0.59 * g + 0.11 * b; };

test('a tree is seen against the floor of its wood: a dark rim, a lit crown, and no straight edge in it', () => {
  const ctx = recorder();
  treeCrown(ctx, 0, 0, 20, TERRAIN_COLORS.forest, 0.5);
  const coats = ctx.drawn.map((d) => light(d.color));
  assert.equal(coats.length, 3);
  assert.ok(coats[0] < coats[1] && coats[1] < coats[2], 'the light lies on top');
  assert.ok(light(TERRAIN_COLORS.forest) - coats[0] > 30, 'the rim is darker than the floor');
  assert.ok(ctx.drawn.every((d) => d.pts.every((p) => p[0] === 'move' || (p[0] === 'arc' && p[5] - p[4] > 6.28))), 'whole rounds only: the half-disc made it an umbrella');
  const tile = { i: 5, jitter: 0.3, elev: 1, terrain: 'pine', river: 0, road: 0 };
  const { ctx: pines } = drawnOn(tile, (c) => drawTileDecor(c, tile, 0, 0, S));
  const sides = pines.drawn.filter((d) => d.kind === 'fill' && d.pts.length === 3 && d.pts[0][0] === 'move').map((d) => [Math.sign(d.pts[1][1] - d.pts[0][1]), light(d.color)]);
  assert.ok(sides.length >= 24, `${sides.length} sides of pines`);
  for (const [side, l] of sides) assert.ok(side < 0 ? l > 90 : l < 70, `side ${side}: ${l.toFixed(0)}`);
});

test('snow lies in fields in the far north, never as a tile here and there, and never beside a green meadow', () => {
  let all = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = worlds.find((x) => x.seed === seed) || generateWorld(seed, { shore: true }), seen = new Set();
    for (const t of w.tiles) {
      if (!t.land || t.terrain !== 'snow') continue;
      all += 1;
      const beside = (i) => neighborIndices(i, w.cols, w.rows).map((n) => w.tiles[n.index]).filter((n) => n.land);
      for (const n of beside(t.i)) assert.ok(!['grass', 'meadow', 'savanna', 'desert'].includes(n.terrain), `seed ${seed}: snow beside ${n.terrain}`);
      if (seen.has(t.i)) continue;
      const field = [t.i];
      seen.add(t.i);
      for (const i of field) for (const n of beside(i)) if (n.terrain === 'snow' && !seen.has(n.i)) { seen.add(n.i); field.push(n.i); }
      assert.ok(field.length >= 3, `seed ${seed}: ${field.length} tiles of snow alone`);
      assert.ok(t.row < w.rows / 2, `seed ${seed}: snow in row ${t.row} of ${w.rows}`);
    }
  }
  assert.ok(all > 60, `${all} tiles of snow in ten worlds`);
});
